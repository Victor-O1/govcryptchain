import { connectDB, Tender, User } from '../../../lib/db.js';
import { authMiddleware } from '../../../lib/auth.js';
import { verifyTransaction, encryptData, decryptData, deriveDeptKey } from '../../../lib/crypto.js';
import { addTransactionToChain, initChain } from '../../../lib/blockchain.js';
import { guardReplay } from '../../../lib/replay.js';
import { emitEvent } from '../../../lib/events.js';
import { parsePage, pageMeta } from '../../../lib/paginate.js';
import { isNonEmpty, isPositiveNumber, firstError } from '../../../lib/validate.js';

// Lazily flip OPEN/UNDER_REVIEW tenders whose deadline has passed (and that were
// never awarded) to CLOSED, so status reflects reality without a cron job.
async function closeExpired() {
  await Tender.updateMany(
    { status:{ $in:['OPEN','UNDER_REVIEW'] }, deadline:{ $ne:null, $lt:new Date() } },
    { $set:{ status:'CLOSED' } }
  );
}

export async function GET(req) {
  try {
    await connectDB();
    await closeExpired();
    const { searchParams } = new URL(req.url);
    const { page, limit, skip } = parsePage(searchParams, { defLimit:20 });
    const claims = authMiddleware(req);

    // department of the requesting government user (for scoped decryption)
    let govDept = null;
    if (claims?.role === 'government') {
      const gov = await User.findById(claims.userId).select('department').lean();
      govDept = gov?.department || null;
    }

    const total = await Tender.countDocuments();
    const tenders = await Tender.find()
      .populate('issuedBy','name department publicKey address')
      .populate('awardedTo','name publicKey address')
      .sort({ createdAt:-1 })
      .skip(skip).limit(limit);

    const result = tenders.map(t => {
      const o = t.toObject();
      // Only a government user IN THE SAME DEPARTMENT can decrypt sensitive details,
      // using a key derived from the server master secret (not from any public key).
      if (claims?.role === 'government' && govDept && t.department === govDept && t.encryptedDetails?.ciphertext) {
        const key = deriveDeptKey(t.department);
        o.decryptedDetails = decryptData(t.encryptedDetails.ciphertext, t.encryptedDetails.tag, t.encryptedDetails.nonce, key) ?? '[Decryption failed]';
      }
      return o;
    });

    return Response.json({ tenders:result, meta: pageMeta(total, page, limit) });
  } catch(e) { console.error(e); return Response.json({ error:e.message },{ status:500 }); }
}

export async function POST(req) {
  try {
    await connectDB();
    await initChain();
    const claims = authMiddleware(req);
    if (!claims || claims.role !== 'government') return Response.json({ error:'Government role required' },{ status:403 });

    const { title, description, department, workType, maxFund, deadline, sensitiveDetails, tx } = await req.json();

    const err = firstError([
      [isNonEmpty(title),          'Tender title is required'],
      [isNonEmpty(department),     'Department is required'],
      [isPositiveNumber(maxFund),  'Maximum fund must be a positive number'],
    ]);
    if (err) return Response.json({ error:err }, { status:400 });

    const gov = await User.findById(claims.userId);

    // Verify the client-signed transaction. The private key never reached us.
    if (tx?.sender !== gov.address) return Response.json({ error:'Transaction sender mismatch' }, { status:400 });
    if (tx?.type !== 'TENDER_ALLOCATION') return Response.json({ error:'Wrong transaction type' }, { status:400 });
    const v = verifyTransaction(tx, gov.publicKey);
    if (!v.valid) return Response.json({ error:`Signature check failed: ${v.reason}` }, { status:400 });

    const tenderId = tx.payload?.tenderId;
    if (!isNonEmpty(tenderId)) return Response.json({ error:'Missing tenderId in signed payload' }, { status:400 });

    // replay guard + chain write
    await guardReplay(tx.txHash, tx.type);
    const block = await addTransactionToChain(tx, gov.address);

    // department-scoped encryption of sensitive details
    const encryptedDetails = sensitiveDetails
      ? encryptData(sensitiveDetails, deriveDeptKey(department))
      : null;

    const tender = await Tender.create({
      tenderId, title, description, department, workType, maxFund,
      deadline: deadline ? new Date(deadline) : null,
      issuedBy: gov._id,
      blockchainTx:{ txHash:tx.txHash, signature:tx.signature, blockIndex:block.index, timestamp:tx.timestamp, algorithm:tx.algorithm },
      encryptedDetails,
    });

    emitEvent(null,'TENDER_PUBLISHED',{ tenderId, title, department, maxFund, txHash:tx.txHash, blockIndex:block.index, issuedBy:gov.name });
    return Response.json({
      tender: await tender.populate('issuedBy','name department publicKey address'),
      blockchainRecord:{ txHash:tx.txHash, signature:tx.signature, blockIndex:block.index, blockHash:block.hash, algorithm:tx.algorithm, powAttempts:block.miningAttempts },
    }, { status:201 });
  } catch(e) {
    if (e.code === 'REPLAY') return Response.json({ error:e.message }, { status:409 });
    console.error(e); return Response.json({ error:e.message },{ status:500 });
  }
}
