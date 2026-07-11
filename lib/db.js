import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || '';

let cached = global._mongoose ?? (global._mongoose = { conn:null, promise:null });

export async function connectDB() {
  if (cached.conn) return cached.conn;
  if (!MONGODB_URI) throw new Error('MONGODB_URI not set in .env.local');
  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, { bufferCommands:false });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

// Does this deployment's MongoDB support multi-document transactions?
// (Atlas replica sets do; a bare standalone mongod does not.) We detect at runtime
// so the same code runs on both, wrapping writes in a transaction when possible.
export async function supportsTransactions() {
  try {
    const admin = mongoose.connection.db.admin();
    const info  = await admin.command({ hello: 1 });
    return !!(info.setName || info.msg === 'isdbgrid');
  } catch { return false; }
}

const HistorySchema = new mongoose.Schema({
  at:       Number,
  outcome:  String,
  delta:    Number,
  newScore: Number,
  txHash:   String,
  note:     String,
}, { _id:false });

const UserSchema = new mongoose.Schema({
  name:      { type:String, required:true },
  email:     { type:String, required:true, unique:true },
  password:  { type:String, required:true },
  role:      { type:String, enum:['government','company','public'], required:true },
  department: String,
  publicKey: { type:String, required:true },
  address:   { type:String, required:true },
  poaCredential: {
    reputationScore:    { type:Number, default:60 },
    isVerified:         { type:Boolean, default:false },
    credentialHash:     String,
    approvedCount:      { type:Number, default:0 },
    rejectedCount:      { type:Number, default:0 },
    contractsWon:       { type:Number, default:0 },
    totalFundsReceived: { type:Number, default:0 },
    level:              { type:String, default:'SILVER' },
    updatedAt:          Number,
    history:            { type:[HistorySchema], default:[] },
  },
}, { timestamps:true });

const TenderSchema = new mongoose.Schema({
  tenderId:    { type:String, required:true, unique:true },
  title:       { type:String, required:true },
  description: String,
  department:  String,
  workType:    String,
  maxFund:     { type:Number, required:true },
  deadline:    Date,
  status:      { type:String, enum:['OPEN','UNDER_REVIEW','AWARDED','CLOSED'], default:'OPEN' },
  issuedBy:    { type:mongoose.Schema.Types.ObjectId, ref:'User' },
  awardedTo:   { type:mongoose.Schema.Types.ObjectId, ref:'User' },
  awardedAmount: Number,
  blockchainTx: { txHash:String, signature:String, blockIndex:Number, timestamp:Number, algorithm:Object },
  encryptedDetails: { ciphertext:String, tag:String, nonce:String },
}, { timestamps:true });

const BidSchema = new mongoose.Schema({
  bidId:        { type:String, required:true, unique:true },
  tenderId:     { type:String, required:true },
  company:      { type:mongoose.Schema.Types.ObjectId, ref:'User' },
  bidAmount:    { type:Number, required:true },
  proposal:     String,
  deliveryDays: Number,
  status:       { type:String, enum:['SUBMITTED','SELECTED','REJECTED'], default:'SUBMITTED' },
  blockchainTx: { txHash:String, signature:String, algorithm:Object },
  poaSnapshot:  { reputationScore:Number, isVerified:Boolean, credentialHash:String, level:String },
}, { timestamps:true });

const WorkBucketSchema = new mongoose.Schema({
  bucketId:           { type:String, required:true, unique:true },
  tenderId:           { type:String, required:true },
  company:            { type:mongoose.Schema.Types.ObjectId, ref:'User' },
  workItems:          [{ task:String, cost:Number, duration:String }],
  totalFundsRequested: Number,
  status:             { type:String, enum:['PENDING','APPROVED','REJECTED'], default:'PENDING' },
  govResponse:        String,
  blockchainTx:       { txHash:String, signature:String, algorithm:Object },
}, { timestamps:true });

const BlockSchema = new mongoose.Schema({
  index:          { type:Number, required:true },
  transactions:   [mongoose.Schema.Types.Mixed],
  previousHash:   String,
  hash:           String,
  nonce:          Number,
  miningAttempts: Number,
  minedBy:        String,
  timestamp:      Number,
  algorithm:      Object,
}, { timestamps:true });

// Replay protection: every processed transaction hash is recorded with a UNIQUE
// index. A resubmitted (replayed) signed transaction fails the insert and is
// rejected — exact, persistent, and works across server restarts / instances.
const ProcessedTxSchema = new mongoose.Schema({
  txHash: { type:String, required:true, unique:true },
  type:   String,
}, { timestamps:true });

export const User        = mongoose.models.User        || mongoose.model('User', UserSchema);
export const Tender      = mongoose.models.Tender      || mongoose.model('Tender', TenderSchema);
export const Bid         = mongoose.models.Bid         || mongoose.model('Bid', BidSchema);
export const WorkBucket  = mongoose.models.WorkBucket  || mongoose.model('WorkBucket', WorkBucketSchema);
export const Block       = mongoose.models.Block       || mongoose.model('Block', BlockSchema);
export const ProcessedTx = mongoose.models.ProcessedTx || mongoose.model('ProcessedTx', ProcessedTxSchema);
