import { connectDB, Block, ProcessedTx } from '../../../lib/db.js';
import { verifyChainIntegrity } from '../../../lib/blockchain.js';
import { parsePage, pageMeta } from '../../../lib/paginate.js';

export async function GET(req) {
  try {
    await connectDB();
    const url    = new URL(req.url);
    const verify = url.searchParams.get('verify') === 'true';
    const { page, limit, skip } = parsePage(url.searchParams, { defLimit:20, maxLimit:100 });

    const total  = await Block.countDocuments();
    const blocks = await Block.find().sort({ index:-1 }).skip(skip).limit(limit).lean();
    const latest = await Block.findOne().sort({ index:-1 }).select('index hash').lean();

    const stats = {
      totalBlocks: total,
      latestBlock: latest?.index ?? 0,
      latestHash:  latest?.hash,
      difficulty:  3,
      seenTx:      await ProcessedTx.countDocuments(),
      algorithm:{ hashing:'BLAKE3', signing:'Ed25519', keyScheme:'Curve25519', encryption:'ChaCha20-Poly1305', consensus:'Proof-of-Work' },
    };

    // integrity report is cached (30s TTL, invalidated on new block)
    const integrityReport = verify ? await verifyChainIntegrity() : null;

    return Response.json({ blocks, stats, integrityReport, meta: pageMeta(total, page, limit) });
  } catch(e) { console.error(e); return Response.json({ error:e.message },{ status:500 }); }
}
