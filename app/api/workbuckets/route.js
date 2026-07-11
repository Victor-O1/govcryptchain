import { connectDB, WorkBucket, Tender, User } from '../../../lib/db.js';
import { authMiddleware } from '../../../lib/auth.js';
import { verifyTransaction } from '../../../lib/crypto.js';
import { addTransactionToChain } from '../../../lib/blockchain.js';
import { guardReplay } from '../../../lib/replay.js';
import { emitEvent } from '../../../lib/events.js';
import { parsePage, pageMeta } from '../../../lib/paginate.js';
import { isNonEmpty, isPositiveNumber, firstError } from '../../../lib/validate.js';

const idEq = (a, b) => String(a) === String(b);

export async function GET(req) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const tenderId = searchParams.get('tenderId');
    const { page, limit, skip } = parsePage(searchParams, { defLimit:20 });
    const claims   = authMiddleware(req);

    let query = tenderId ? { tenderId } : {};
    if (claims?.role === 'company') query.company = claims.userId;

    const total = await WorkBucket.countDocuments(query);
    const buckets = await WorkBucket.find(query)
      .populate('company','name publicKey address')
      .sort({ createdAt:-1 })
      .skip(skip).limit(limit);

    return Response.json({ buckets, meta: pageMeta(total, page, limit) });
  } catch(e) { console.error(e); return Response.json({ error:e.message },{ status:500 }); }
}

export async function POST(req) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    if (!claims || claims.role !== 'company') return Response.json({ error:'Company role required' },{ status:403 });

    const { tenderId, workItems, tx } = await req.json();
    if (!isNonEmpty(tenderId)) return Response.json({ error:'tenderId is required' }, { status:400 });
    if (!Array.isArray(workItems) || workItems.length === 0) return Response.json({ error:'At least one work item is required' }, { status:400 });

    // validate each work item
    for (const it of workItems) {
      const e = firstError([
        [isNonEmpty(it.task),              'Every work item needs a task description'],
        [isPositiveNumber(Number(it.cost)),'Every work item needs a positive cost'],
      ]);
      if (e) return Response.json({ error:e }, { status:400 });
    }

    const company = await User.findById(claims.userId);
    const tender  = await Tender.findOne({ tenderId });
    if (!tender) return Response.json({ error:'Tender not found' },{ status:404 });
    if (!idEq(tender.awardedTo, company._id)) return Response.json({ error:'Only the awarded company can create a work bucket' },{ status:403 });

    const totalFundsRequested = workItems.reduce((s,i)=> s + (parseFloat(i.cost)||0), 0);

    // ── FUND CAP: total requested may not exceed the awarded contract value ──
    const cap = tender.awardedAmount ?? tender.maxFund;
    const alreadyRequested = (await WorkBucket.find({ tenderId, company:company._id, status:{ $in:['PENDING','APPROVED'] } }).lean())
      .reduce((s,b)=> s + (b.totalFundsRequested||0), 0);
    if (totalFundsRequested + alreadyRequested > cap) {
      return Response.json({ error:`Fund request exceeds the awarded contract value. Cap: ₹${cap.toLocaleString('en-IN')}, already requested: ₹${alreadyRequested.toLocaleString('en-IN')}` }, { status:400 });
    }

    // verify signed transaction
    if (tx?.sender !== company.address)        return Response.json({ error:'Transaction sender mismatch' }, { status:400 });
    if (tx?.type !== 'WORK_BUCKET_CREATED')    return Response.json({ error:'Wrong transaction type' }, { status:400 });
    const v = verifyTransaction(tx, company.publicKey);
    if (!v.valid) return Response.json({ error:`Signature check failed: ${v.reason}` },{ status:400 });

    const bucketId = tx.payload?.bucketId;
    if (!isNonEmpty(bucketId)) return Response.json({ error:'Missing bucketId in signed payload' }, { status:400 });

    await guardReplay(tx.txHash, tx.type);
    const block = await addTransactionToChain(tx, company.address);

    const bucket = await WorkBucket.create({
      bucketId, tenderId, company:company._id,
      workItems: workItems.map(i=>({ task:i.task, cost:parseFloat(i.cost), duration:i.duration })),
      totalFundsRequested,
      blockchainTx:{ txHash:tx.txHash, signature:tx.signature, algorithm:tx.algorithm },
    });

    emitEvent('government','WORK_BUCKET_CREATED',{ bucketId, tenderId, tenderTitle:tender.title, companyName:company.name, totalFundsRequested, txHash:tx.txHash, blockIndex:block.index });
    return Response.json({
      bucket: await bucket.populate('company','name publicKey address'),
      blockchainRecord:{ txHash:tx.txHash, blockIndex:block.index, blockHash:block.hash },
    }, { status:201 });
  } catch(e) {
    if (e.code === 'REPLAY') return Response.json({ error:e.message }, { status:409 });
    console.error(e); return Response.json({ error:e.message },{ status:500 });
  }
}
