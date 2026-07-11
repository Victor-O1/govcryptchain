import { connectDB, Bid, Tender, User } from '../../../lib/db.js';
import { authMiddleware } from '../../../lib/auth.js';
import { verifyTransaction } from '../../../lib/crypto.js';
import { addTransactionToChain } from '../../../lib/blockchain.js';
import { guardReplay } from '../../../lib/replay.js';
import { emitEvent } from '../../../lib/events.js';
import { parsePage, pageMeta } from '../../../lib/paginate.js';
import { levelFor } from '../../../lib/poa.js';
import { isNonEmpty, isPositiveNumber, isPositiveInt, firstError } from '../../../lib/validate.js';

export async function GET(req) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const tenderId = searchParams.get('tenderId');
    const sortBy   = searchParams.get('sortBy') || 'bidAmount';
    const order    = searchParams.get('order')==='desc' ? -1 : 1;
    const { page, limit, skip } = parsePage(searchParams, { defLimit:20 });
    const claims   = authMiddleware(req);

    let query = tenderId ? { tenderId } : {};
    if (claims?.role === 'company') query.company = claims.userId;

    const total = await Bid.countDocuments(query);
    const bids = await Bid.find(query)
      .populate('company','name publicKey address poaCredential')
      .sort({ [sortBy==='reputationScore'?'poaSnapshot.reputationScore':'bidAmount']: order })
      .skip(skip).limit(limit);

    const meta = pageMeta(total, page, limit);
    if (!claims || claims.role === 'public') {
      return Response.json({
        bids: bids.map(b=>({ bidId:b.bidId, tenderId:b.tenderId, bidAmount:b.bidAmount, deliveryDays:b.deliveryDays, status:b.status, poaSnapshot:b.poaSnapshot, blockchainTx:b.blockchainTx, companyName:b.company?.name, companyAddress:b.company?.address, createdAt:b.createdAt })),
        meta,
      });
    }
    return Response.json({ bids, meta });
  } catch(e) { console.error(e); return Response.json({ error:e.message },{ status:500 }); }
}

export async function POST(req) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    if (!claims || claims.role !== 'company') return Response.json({ error:'Company role required' },{ status:403 });

    const { tenderId, bidAmount, proposal, deliveryDays, tx } = await req.json();

    const err = firstError([
      [isNonEmpty(tenderId),          'tenderId is required'],
      [isPositiveNumber(bidAmount),   'Bid amount must be a positive number'],
      [isPositiveInt(deliveryDays),   'Delivery days must be a positive whole number'],
    ]);
    if (err) return Response.json({ error:err }, { status:400 });

    const company = await User.findById(claims.userId);
    const tender  = await Tender.findOne({ tenderId });
    if (!tender) return Response.json({ error:'Tender not found' },{ status:404 });

    // deadline enforcement
    if (tender.deadline && Date.now() > new Date(tender.deadline).getTime()) {
      if (tender.status !== 'AWARDED') { tender.status = 'CLOSED'; await tender.save(); }
      return Response.json({ error:'Tender deadline has passed' },{ status:400 });
    }
    if (!['OPEN','UNDER_REVIEW'].includes(tender.status)) return Response.json({ error:'Tender is not accepting bids' },{ status:400 });
    if (bidAmount > tender.maxFund) return Response.json({ error:'Bid exceeds max fund' },{ status:400 });
    if (await Bid.findOne({ tenderId, company:company._id })) return Response.json({ error:'You have already bid on this tender' },{ status:400 });

    // verify client-signed transaction
    if (tx?.sender !== company.address) return Response.json({ error:'Transaction sender mismatch' }, { status:400 });
    if (tx?.type !== 'BID_SUBMISSION')  return Response.json({ error:'Wrong transaction type' }, { status:400 });
    const v = verifyTransaction(tx, company.publicKey);
    if (!v.valid) return Response.json({ error:`Signature check failed: ${v.reason}` },{ status:400 });

    const bidId = tx.payload?.bidId;
    if (!isNonEmpty(bidId)) return Response.json({ error:'Missing bidId in signed payload' }, { status:400 });

    await guardReplay(tx.txHash, tx.type);
    const block = await addTransactionToChain(tx, company.address);

    // live PoA snapshot from the DB at submit time
    const cred = company.poaCredential || {};
    const bid = await Bid.create({
      bidId, tenderId, company:company._id, bidAmount, proposal, deliveryDays,
      blockchainTx:{ txHash:tx.txHash, signature:tx.signature, algorithm:tx.algorithm },
      poaSnapshot:{ reputationScore:cred.reputationScore ?? 60, isVerified:cred.isVerified ?? false, credentialHash:cred.credentialHash ?? null, level:cred.level ?? levelFor(cred.reputationScore ?? 60) },
    });

    // first bid moves the tender into UNDER_REVIEW
    if (tender.status === 'OPEN') { tender.status = 'UNDER_REVIEW'; await tender.save(); }

    emitEvent('government','BID_SUBMITTED',{ bidId, tenderId, bidAmount, companyName:company.name, companyAddress:company.address, reputationScore:cred.reputationScore, txHash:tx.txHash, blockIndex:block.index });
    return Response.json({
      bid: await bid.populate('company','name publicKey address poaCredential'),
      blockchainRecord:{ txHash:tx.txHash, signature:tx.signature, blockIndex:block.index, blockHash:block.hash, algorithm:tx.algorithm, powAttempts:block.miningAttempts, verificationResult:v },
    }, { status:201 });
  } catch(e) {
    if (e.code === 'REPLAY') return Response.json({ error:e.message }, { status:409 });
    console.error(e); return Response.json({ error:e.message },{ status:500 });
  }
}
