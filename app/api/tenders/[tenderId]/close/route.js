import { connectDB, Tender, User } from '../../../../../lib/db.js';
import { authMiddleware } from '../../../../../lib/auth.js';
import { emitEvent } from '../../../../../lib/events.js';

// Government can manually close a tender that is still open/under review
// (e.g. cancelled, or bidding window ended early). Awarded tenders can't be closed.
export async function POST(req, { params }) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    if (!claims || claims.role !== 'government') return Response.json({ error:'Government role required' }, { status:403 });

    const { tenderId } = params;
    const gov    = await User.findById(claims.userId).select('department');
    const tender = await Tender.findOne({ tenderId });
    if (!tender) return Response.json({ error:'Tender not found' }, { status:404 });
    if (tender.department !== gov.department) return Response.json({ error:'You can only close tenders from your own department' }, { status:403 });
    if (tender.status === 'AWARDED') return Response.json({ error:'An awarded tender cannot be closed' }, { status:400 });
    if (tender.status === 'CLOSED')  return Response.json({ error:'Tender already closed' }, { status:400 });

    tender.status = 'CLOSED';
    await tender.save();
    emitEvent(null,'TENDER_CLOSED',{ tenderId, title:tender.title });
    return Response.json({ message:'Tender closed', status:'CLOSED' });
  } catch(e) { console.error(e); return Response.json({ error:e.message }, { status:500 }); }
}
