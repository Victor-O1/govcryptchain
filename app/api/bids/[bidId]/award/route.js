import { connectDB, Bid, Tender, User } from '../../../../../lib/db.js';
import { authMiddleware } from '../../../../../lib/auth.js';
import { verifyTransaction } from '../../../../../lib/crypto.js';
import { addTransactionToChain } from '../../../../../lib/blockchain.js';
import { guardReplay } from '../../../../../lib/replay.js';
import { emitEvent } from '../../../../../lib/events.js';
import { withTx } from '../../../../../lib/txn.js';
import { applyOutcome } from '../../../../../lib/poa.js';

const idEq = (a, b) => String(a) === String(b);

export async function POST(req, { params }) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    if (!claims || claims.role !== 'government') return Response.json({ error:'Government role required' },{ status:403 });

    const { bidId } = params;
    const { tx } = await req.json();

    const bid = await Bid.findOne({ bidId }).populate('company');
    if (!bid) return Response.json({ error:'Bid not found' },{ status:404 });

    const tender = await Tender.findOne({ tenderId:bid.tenderId });
    if (!tender) return Response.json({ error:'Tender not found' },{ status:404 });
    const gov = await User.findById(claims.userId);

    // ── state guards (idempotency): can only award an un-awarded, valid tender/bid ──
    if (tender.department !== gov.department) return Response.json({ error:'You can only award tenders from your own department' },{ status:403 });
    if (tender.status === 'AWARDED') return Response.json({ error:'This tender has already been awarded' },{ status:409 });
    if (tender.status === 'CLOSED')  return Response.json({ error:'This tender is closed' },{ status:409 });
    if (bid.status !== 'SUBMITTED')  return Response.json({ error:`Bid is not awardable (status: ${bid.status})` },{ status:409 });

    // ── verify client-signed award transaction ──
    if (tx?.sender !== gov.address)     return Response.json({ error:'Transaction sender mismatch' },{ status:400 });
    if (tx?.type !== 'CONTRACT_AWARD')  return Response.json({ error:'Wrong transaction type' },{ status:400 });
    if (!idEq(tx?.receiver, bid.company.address)) return Response.json({ error:'Award receiver must be the winning company' },{ status:400 });
    const v = verifyTransaction(tx, gov.publicKey);
    if (!v.valid) return Response.json({ error:`Signature check failed: ${v.reason}` },{ status:400 });

    let block;
    await withTx(async (session) => {
      await guardReplay(tx.txHash, tx.type, session);
      block = await addTransactionToChain(tx, gov.address, session);

      bid.status      = 'SELECTED';
      tender.status   = 'AWARDED';
      tender.awardedTo = bid.company._id;
      tender.awardedAmount = bid.bidAmount;
      await bid.save({ session });
      await tender.save({ session });

      // every other bid on this tender is rejected
      await Bid.updateMany({ tenderId:bid.tenderId, bidId:{ $ne:bidId } }, { status:'REJECTED' }, { session });

      // PoA: winning a contract is a small trust bump
      const winner = await User.findById(bid.company._id).session(session);
      winner.poaCredential = applyOutcome(winner.poaCredential, 'CONTRACT_WON', {
        companyId: winner._id.toString(), amount: bid.bidAmount, contractValue: tender.maxFund, txHash: tx.txHash, note:`Won ${tender.tenderId}`,
      });
      await winner.save({ session });
    });

    emitEvent(bid.company._id.toString(),'CONTRACT_AWARDED',{ tenderId:bid.tenderId, tenderTitle:tender.title, yourBid:bid.bidAmount, txHash:tx.txHash, message:'Your bid has been selected!' });
    emitEvent('company','BID_STATUS_UPDATE',{ tenderId:bid.tenderId, status:'AWARDED' });
    emitEvent(null,'TENDER_AWARDED',{ tenderId:bid.tenderId, tenderTitle:tender.title, awardedTo:bid.company.name, amount:bid.bidAmount, txHash:tx.txHash, blockIndex:block.index });

    return Response.json({ message:'Contract awarded', blockchainRecord:{ txHash:tx.txHash, signature:tx.signature, blockIndex:block.index, blockHash:block.hash } });
  } catch(e) {
    if (e.code === 'REPLAY') return Response.json({ error:e.message }, { status:409 });
    console.error(e); return Response.json({ error:e.message },{ status:500 });
  }
}
