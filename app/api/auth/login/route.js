import { connectDB, User } from '../../../../lib/db.js';
import { signToken } from '../../../../lib/auth.js';
import { isEmail } from '../../../../lib/validate.js';
import { rateLimit, clientIp } from '../../../../lib/ratelimit.js';
import bcrypt from 'bcryptjs';

export async function POST(req) {
  try {
    const rl = rateLimit(`login:${clientIp(req)}`, { windowMs:60_000, max:10 });
    if (!rl.ok) return Response.json({ error:'Too many login attempts. Please wait a minute.' }, { status:429 });

    await connectDB();
    const { email, password } = await req.json();
    if (!isEmail(email) || !password) return Response.json({ error:'Invalid credentials' }, { status:401 });

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !await bcrypt.compare(password, user.password))
      return Response.json({ error:'Invalid credentials' }, { status:401 });

    const token = signToken({ userId:user._id.toString(), role:user.role, publicKey:user.publicKey, department:user.department });
    return Response.json({
      token,
      user:{ id:user._id, name:user.name, email:user.email, role:user.role, department:user.department, publicKey:user.publicKey, address:user.address, poaCredential:user.poaCredential },
    });
  } catch(e) { console.error(e); return Response.json({ error:e.message },{ status:500 }); }
}
