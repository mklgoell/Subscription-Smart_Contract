import mongoose from 'mongoose'

export async function connectDb(uri?: string) {
  const mongoUri = uri || process.env.MONGODB_URI
  if (!mongoUri) {
    console.warn('[db] MONGODB_URI not set; running in memory-only mode')
    return
  }
  if (mongoose.connection.readyState === 1) return
  await mongoose.connect(mongoUri)
  console.log('[db] connected')
}

const addr = {
  type: String,
  required: true,
  lowercase: true,
  trim: true,
}

const SubscriberSchema = new mongoose.Schema(
  {
    payer: { ...addr, unique: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { collection: 'subscribers' }
)

export const Subscriber = mongoose.models.Subscriber || mongoose.model('Subscriber', SubscriberSchema)

const EventSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['subscribed', 'charged', 'failed'], required: true },
    payer: addr,
    token: addr,
    amount: { type: String, required: true }, // store as string to preserve bigints
    chargedAt: { type: Number },
    failedAt: { type: Number },
    nextCharge: { type: Number },
    txHash: { type: String, index: true },
    createdAt: { type: Date, default: () => new Date() },
    // subscribed-only fields
    intervalSecs: { type: Number },
    startAt: { type: Number },
  },
  { collection: 'events' }
)
EventSchema.index({ payer: 1, createdAt: -1 })

export const EventModel = mongoose.models.Event || mongoose.model('Event', EventSchema)

const UserSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { collection: 'users' }
)

export const User = mongoose.models.User || mongoose.model('User', UserSchema)
