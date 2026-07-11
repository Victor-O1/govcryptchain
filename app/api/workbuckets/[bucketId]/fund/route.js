import { connectDB, WorkBucket, User, Tender } from '../../../../../lib/db.js';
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

    const { bucketId } = params;
    const { decision, govResponse, tx } = await req.json();
    if (!['APPROVED','REJECTED'].includes(decision)) return Response.json({ error:'Decision must be APPROVED or REJECTED' },{ status:400 });

    const bucket = await WorkBucket.findOne({ bucketId }).populate('company');
    if (!bucket) return Response.json({ error:'Work bucket not found' },{ status:404 });

    // ── state guard (idempotency): can only decide a PENDING bucket once ──
    if (bucket.status !== 'PENDING') return Response.json({ error:`This request was already ${bucket.status.toLowerCase()}` },{ status:409 });

    const gov    = await User.findById(claims.userId);
    const tender = await Tender.findOne({ tenderId:bucket.tenderId });
    if (tender && tender.department !== gov.department) return Response.json({ error:'You can only decide funds for your own department' },{ status:403 });

    const expectedType = decision === 'APPROVED' ? 'FUND_RELEASED' : 'FUND_REJECTED';
    if (tx?.sender !== gov.address)  return Response.json({ error:'Transaction sender mismatch' },{ status:400 });
    if (tx?.type !== expectedType)   return Response.json({ error:'Transaction type does not match the decision' },{ status:400 });
    if (!idEq(tx?.receiver, bucket.company.address)) return Response.json({ error:'Fund receiver must be the requesting company' },{ status:400 });
    const v = verifyTransaction(tx, gov.publicKey);
    if (!v.valid) return Response.json({ error:`Signature check failed: ${v.reason}` },{ status:400 });

    let block, newCred;
    await withTx(async (session) => {
      await guardReplay(tx.txHash, tx.type, session);
      block = await addTransactionToChain(tx, gov.address, session);

      bucket.status = decision;
      bucket.govResponse = govResponse || '';
      await bucket.save({ session });

      // ── PoA: approval raises the company's reputation, rejection lowers it ──
      const company = await User.findById(bucket.company._id).session(session);
      newCred = applyOutcome(company.poaCredential, decision, {
        companyId: company._id.toString(),
        amount: bucket.totalFundsRequested,
        contractValue: tender?.awardedAmount ?? tender?.maxFund ?? 0,
        txHash: tx.txHash,
        note: `${decision} ${bucket.bucketId}`,
      });
      company.poaCredential = newCred;
      await company.save({ session });
    });

    emitEvent(bucket.company._id.toString(),'FUND_DECISION',{
      bucketId, tenderId:bucket.tenderId, tenderTitle:tender?.title, decision, govResponse,
      totalFundsRequested:bucket.totalFundsRequested, txHash:tx.txHash, blockIndex:block.index,
      newReputationScore:newCred.reputationScore, newLevel:newCred.level,
      message: decision==='APPROVED'
        ? `Funds of ₹${bucket.totalFundsRequested?.toLocaleString('en-IN')} approved! Reputation is now ${newCred.reputationScore} (${newCred.level}).`
        : `Fund request rejected. Reason: ${govResponse}. Reputation is now ${newCred.reputationScore} (${newCred.level}).`,
    });
    emitEvent(null,'FUND_DECISION_PUBLIC',{ tenderId:bucket.tenderId, decision, txHash:tx.txHash, blockIndex:block.index });

    return Response.json({ message:`Work bucket ${decision.toLowerCase()}`, poa:{ reputationScore:newCred.reputationScore, level:newCred.level, isVerified:newCred.isVerified }, blockchainRecord:{ txHash:tx.txHash, blockIndex:block.index, blockHash:block.hash } });
  } catch(e) {
    if (e.code === 'REPLAY') return Response.json({ error:e.message }, { status:409 });
    console.error(e); return Response.json({ error:e.message },{ status:500 });
  }
}
