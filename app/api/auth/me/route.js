import { connectDB, User } from '../../../../lib/db.js';
import { authMiddleware } from '../../../../lib/auth.js';

export async function GET(req) {
  try {
    await connectDB();
    const c = authMiddleware(req);
    if (!c) return Response.json({ error:'Unauthorized' },{ status:401 });
    const u = await User.findById(c.userId).select('-password').lean();
    if (!u) return Response.json({ error:'Not found' },{ status:404 });
    return Response.json({ user:{ id:u._id, name:u.name, email:u.email, role:u.role, department:u.department, publicKey:u.publicKey, address:u.address, poaCredential:u.poaCredential } });
  } catch(e) { return Response.json({ error:e.message },{ status:500 }); }
}
