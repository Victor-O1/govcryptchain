import { connectDB, User } from '../../../../lib/db.js';
import { generateKeyPair } from '../../../../lib/crypto.js';
import { signToken } from '../../../../lib/auth.js';
import { initCredential } from '../../../../lib/poa.js';
import { isNonEmpty, isEmail, passwordProblem, firstError } from '../../../../lib/validate.js';
import { rateLimit, clientIp } from '../../../../lib/ratelimit.js';
import bcrypt from 'bcryptjs';

export async function POST(req) {
  try {
    // throttle account creation per IP
    const rl = rateLimit(`register:${clientIp(req)}`, { windowMs:60_000, max:5 });
    if (!rl.ok) return Response.json({ error:'Too many attempts. Please wait a minute and try again.' }, { status:429 });

    await connectDB();
    const { name, email, password, role, department } = await req.json();

    const err = firstError([
      [isNonEmpty(name),                       'Name is required'],
      [isEmail(email),                         'Enter a valid email address'],
      [['government','company','public'].includes(role), 'Invalid role'],
      [passwordProblem(password) === null,     passwordProblem(password) || 'Weak password'],
      [role !== 'government' || isNonEmpty(department), 'Government accounts must specify a department'],
    ]);
    if (err) return Response.json({ error:err }, { status:400 });

    if (await User.findOne({ email: email.trim().toLowerCase() }))
      return Response.json({ error:'Email already registered' }, { status:409 });

    const { privateKey, publicKey, address } = generateKeyPair();

    const doc = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: await bcrypt.hash(password, 10),
      role,
      department: department?.trim(),
      publicKey, address,
    };
    // Companies start with a real, seeded PoA credential (score 60).
    if (role === 'company') doc.poaCredential = initCredential('pending');

    const user = await User.create(doc);

    // credential hash was seeded with a placeholder id — refresh with real _id
    if (role === 'company') {
      const fresh = initCredential(user._id.toString());
      user.poaCredential = fresh;
      await user.save();
    }

    const token = signToken({ userId:user._id.toString(), role:user.role, publicKey:user.publicKey, department:user.department });
    return Response.json({
      token,
      user:{ id:user._id, name:user.name, email:user.email, role:user.role, department:user.department, publicKey, address, poaCredential:user.poaCredential },
      privateKey,
    }, { status:201 });
  } catch(e) { console.error(e); return Response.json({ error:e.message },{ status:500 }); }
}
