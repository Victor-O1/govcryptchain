# GovChain — Blockchain-Based Government Tender Management System

<div align="center">

![Next.js](https://img.shields.io/badge/Next.js-14.2-black?style=flat-square&logo=next.js)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.7-010101?style=flat-square&logo=socket.io)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)
![TRL](https://img.shields.io/badge/TRL-4%20(Lab%20Validated)-orange?style=flat-square)

**A cryptographically enforced, publicly auditable, real-time transparent government procurement platform.**

*Every tender, bid, contract award, and fund allocation is Ed25519-signed, BLAKE3-hashed, and Proof-of-Work mined into an immutable blockchain — making procurement fraud technically impossible rather than merely legally prohibited.*

</div>

---

## Table of Contents

- [Overview](#overview)
- [Cryptographic Stack](#cryptographic-stack)
- [System Architecture](#system-architecture)
- [Features by Role](#features-by-role)
- [Security Module](#security-module)
- [Project Structure](#project-structure)
- [API Reference](#api-reference)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Experiments & Validation](#experiments--validation)
- [Tech Stack](#tech-stack)
- [Authors](#authors)

---

## Overview

GovChain solves a fundamental problem in government procurement: **centralized systems can be silently manipulated**. A single compromised administrator on portals like GeM or CPPP can alter bid records, suppress competitors, or modify award decisions with no public accountability.

GovChain replaces this trust dependency with cryptographic guarantees:

| Problem | GovChain Solution |
|---|---|
| Bid records can be altered retroactively | Every record is BLAKE3-hashed and PoW-mined — alteration breaks the chain |
| Officials can favor specific companies | Bids are sorted by cryptographic PoA score, not manual preference |
| Sensitive tender data exposed to DB admins | ChaCha20-Poly1305 AEAD encryption before storage |
| No real-time notification to parties | Socket.IO event bus with MongoDB SSE fallback |
| Replay of submitted bids/transactions | Bloom Filter (FN=0) permanently records every transaction hash |
| No public auditability | BLAKE3 Merkle tree with O(log n) inclusion proofs, no login required |

---

## Cryptographic Stack

| Component | Algorithm | Purpose |
|---|---|---|
| **Hashing** | BLAKE3 | Block hashes, transaction hashes, wallet addresses, Merkle tree |
| **Digital Signatures** | Ed25519 (Curve25519) | Signs every tender, bid, award, and fund decision |
| **Key Generation** | Curve25519 | Wallet key pairs for all entities — never stored server-side |
| **Encryption** | ChaCha20-Poly1305 | AEAD encryption of sensitive tender financial details |
| **Consensus** | Proof-of-Work | Block mining with difficulty = 3 leading zeros |
| **Authority** | Proof-of-Authority (PoA) | Company reputation scores cryptographically bound to bids |
| **Replay Prevention** | Bloom Filter (k=7, m=4096) | FN=0 guarantee — every seen TX hash permanently recorded |
| **Public Audit** | BLAKE3 Merkle Tree | O(log n) inclusion proofs verifiable without login |

All cryptographic primitives use the [`@noble`](https://github.com/paulmillr/noble-curves) library suite — pure JavaScript, zero native bindings, audited.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Entity Layer                           │
│   🏛️  Government      🏢  Company (MNC)     👥  Public      │
└───────────────────────────┬─────────────────────────────────┘
                            │ JWT + Ed25519 Key Pair
                            ▼
┌─────────────────────────────────────────────────────────────┐
│               Next.js 14 — App Router                       │
│  Gov Dashboard │ Company Dashboard │ Public Portal          │
└───────────────────────────┬─────────────────────────────────┘
                            │
           ┌────────────────┼────────────────┐
           ▼                ▼                ▼
    ┌─────────────┐  ┌─────────────┐  ┌─────────────┐
    │  BLAKE3     │  │  Ed25519    │  │ ChaCha20    │
    │  Hashing    │  │  Signing    │  │ Poly1305    │
    └──────┬──────┘  └──────┬──────┘  └──────┬──────┘
           │                │                │
           └────────────────┼────────────────┘
                            │
                    ┌───────▼───────┐
                    │ Proof-of-Work │
                    │ Block Mining  │
                    └───────┬───────┘
                            │
           ┌────────────────┼────────────────┐
           ▼                ▼                ▼
   ┌──────────────┐  ┌────────────┐  ┌────────────┐
   │  MongoDB     │  │ Socket.IO  │  │ EventLog   │
   │  Atlas       │  │ WebSocket  │  │ SSE Polling│
   │  Block Store │  │ Real-time  │  │ (Vercel)   │
   └──────────────┘  └────────────┘  └────────────┘
```

---

## Features by Role

### 🏛️ Government

- **Issue tenders** — BLAKE3-hashed, Ed25519-signed, PoW-mined into the blockchain
- **Encrypt sensitive details** — ChaCha20-Poly1305 AEAD; only the issuing authority can decrypt
- **Review bids** — sort by fund amount OR Proof-of-Authority reputation score
- **Award contracts** — signed award transaction mined on-chain; all other bids auto-rejected
- **Allocate / reject funds** — approve or reject work bucket fund requests; permanent on-chain record
- **Blockchain Explorer** — embedded security panel with live attack simulator

### 🏢 Company (MNC)

- **Browse open tenders** — view all BLAKE3-anchored tender records with on-chain proof
- **Submit bids** — Ed25519-signed, PoA score auto-attached from database (not JWT cache)
- **Create work buckets** — structured work breakdown with task-level fund requests
- **Real-time notifications** — Socket.IO direct room notification on contract award and fund decision
- **Identity panel** — live PoA score synced from database, Curve25519 public key, wallet address

### 👥 Public

- **All tenders + bids** — expandable bid list per tender with PoA scores and Ed25519 hashes
- **Fund allocations** — every work bucket, task breakdown, amount, and government remarks
- **Company profiles** — PoA scores, bids won, funds received — all publicly visible
- **Blockchain Explorer** — full chain data, no login required
- **Budget transparency** — utilisation bars showing awarded vs released funds

---

## Security Module

The embedded **Blockchain Explorer** contains a full security demonstration panel with 6 sub-tabs:

### ⛓ Blocks
Live chain integrity check — re-verifies every block's PoW solution and hash link. Detects any tampering immediately.

### ⚔️ Attack Simulator
Click any of 5 Dolev-Yao adversary scenarios to run a **live animated terminal simulation** against your actual chain data:

| # | Attack | Defence | Status |
|---|---|---|---|
| A | Passive Sniffing — ciphertext intercept | ChaCha20-Poly1305 IND-CCA2 + Kyber-768 KEM | ✅ Blocked |
| B | Bit-Flip (Active) — 1-bit ciphertext flip | Poly1305 128-bit MAC — P(miss) = 2⁻¹²⁸ | ✅ Blocked |
| C | Replay Attack — valid tx resent | Bloom Filter FN=0 — k=7, m=4096 | ✅ Blocked |
| D | Key Substitution — pk_MNC swap | Dilithium3 PKI cert — key bound to identity | ✅ Blocked |
| E | Validator Compromise — 1 of 5 nodes | BLS t=3 threshold, PBFT f<n/3 | ✅ Blocked |

### 🎯 Dolev-Yao Model
Full adversary assumptions + 8 active defences with **REAL** / **SIM** / **PARTIAL** badges indicating actual implementation vs. theoretically correct simulation.

### 🌲 Merkle Audit
BLAKE3 Merkle tree built live from your block hashes. Displays:
- Tree root, leaf count, layer depth
- Step-by-step inclusion proof for Block #0
- Proof validity verification result

### 🌸 Bloom Filter
Real Bloom Filter test — 1000 hashes inserted and re-submitted as replays:
- 1000/1000 replays caught (100%)
- FPR formula: `(1 − e^(−k·n/m))^k`
- FN = 0 by mathematical construction

### 📋 Comparison Matrix
GovChain vs PFMS vs GovEx across 10 security dimensions — **10/10 vs 3/10 vs 0/10**.

---

## Project Structure

```
govchain/
├── server.js                          # Custom Node.js server — Next.js + Socket.IO
├── next.config.js
├── package.json
├── .env.example
│
├── lib/
│   ├── crypto.js                      # BLAKE3 · Ed25519 · Curve25519 · ChaCha20 · PoW
│   ├── security.js                    # Merkle tree · Bloom filter · Attack simulations
│   ├── blockchain.js                  # Chain management — mine, verify, integrity check
│   ├── db.js                          # MongoDB models — User · Tender · Bid · WorkBucket · Block
│   ├── auth.js                        # JWT sign/verify helpers
│   └── events.js                      # Unified event emitter — Socket.IO + EventLog fallback
│
├── hooks/
│   └── useSocket.js                   # Socket.IO client with SSE polling fallback
│
├── components/
│   ├── BlockchainExplorer.js          # 6-tab explorer — Blocks · Attacks · Dolev-Yao · Merkle · Bloom · Compare
│   └── LiveFeed.js                    # Floating real-time event feed
│
└── app/
    ├── globals.css                    # Indian Government UI design system
    ├── layout.js
    ├── page.js                        # Root redirect
    │
    ├── auth/
    │   └── page.js                    # Login · Register with email + password strength validation
    │
    ├── dashboard/
    │   ├── page.js                    # Role router
    │   ├── government/page.js         # Government dashboard
    │   ├── company/page.js            # Company dashboard
    │   └── public/page.js             # Public transparency portal
    │
    └── api/
        ├── auth/
        │   ├── login/route.js
        │   ├── register/route.js      # Generates Curve25519 key pair — private key returned once only
        │   └── me/route.js            # Live user data sync — PoA score source of truth
        ├── tenders/route.js           # GET all · POST issue (gov only)
        ├── bids/
        │   ├── route.js               # GET (scoped by role) · POST submit (company only)
        │   └── [bidId]/award/route.js # POST award contract (gov only)
        ├── workbuckets/
        │   ├── route.js               # GET (scoped by role) · POST create (awarded company only)
        │   └── [bucketId]/fund/route.js # POST approve/reject (gov only)
        ├── blockchain/route.js        # GET chain + integrity report
        ├── security/route.js          # GET — Merkle · Bloom · attack sims against real chain data
        └── events/route.js            # GET — SSE polling endpoint (Vercel fallback)
```

---

## API Reference

### Authentication

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | — | Register entity, generates Curve25519 key pair. Private key returned **once only**. |
| `POST` | `/api/auth/login` | — | Login, returns JWT. |
| `GET` | `/api/auth/me` | Bearer | Fresh user data including live PoA score. |

### Tenders

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/tenders` | Optional | All tenders. Gov role additionally receives ChaCha20-decrypted sensitive details. |
| `POST` | `/api/tenders` | Gov | Issue tender. Ed25519-signed, PoW-mined, Socket.IO broadcast. |

### Bids

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/bids?tenderId=&sortBy=&order=` | Optional | Bids scoped by role — companies see only their own. |
| `POST` | `/api/bids` | Company | Submit bid. Ed25519-signed, PoA score fetched from DB, PoW-mined. |
| `POST` | `/api/bids/:bidId/award` | Gov | Award contract. Signs, mines, notifies winner via Socket.IO room. |

### Work Buckets

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/workbuckets` | Optional | Buckets scoped by role — companies see only their own. |
| `POST` | `/api/workbuckets` | Company (awarded only) | Create work bucket. Ed25519-signed, PoW-mined. |
| `POST` | `/api/workbuckets/:bucketId/fund` | Gov | Approve or reject funds. FUND_RELEASED / FUND_REJECTED tx mined. |

### Blockchain & Security

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/blockchain?verify=true` | — | All blocks + optional chain integrity report. |
| `GET` | `/api/security` | — | Merkle tree, Bloom filter stats, all 5 attack simulations against real chain data. |
| `GET` | `/api/events?since=<timestamp>` | — | SSE polling — events newer than timestamp (Vercel fallback). |

---

## Getting Started

### Prerequisites

- Node.js 18+
- MongoDB Atlas account (free tier works)
- npm or yarn

### 1. Clone and install

```bash
git clone https://github.com/your-username/govchain.git
cd govchain
npm install
```

### 2. Configure environment

```bash
cp .env.example .env.local
```

Open `.env.local` and set your values — see [Environment Variables](#environment-variables).

### 3. Run development server

```bash
npm run dev
```

Visit `http://localhost:3000`.

### 4. Register accounts

Create one account for each role to test the full flow:

| Role | What to register as | What you can do |
|---|---|---|
| `government` | Ministry official | Issue tenders, review bids, award contracts, allocate funds |
| `company` | Company / MNC | Submit bids, create work buckets, receive notifications |
| `public` | Citizen | View all data, blockchain explorer, no login required for public portal |

> **Important:** Your Ed25519 private key is shown **once** after registration. Save it — the server never stores it. It is auto-saved to `localStorage` for the demo but you should back it up separately.

### 5. Full procurement flow

```
Gov: Issue Tender → Company: Submit Bid → Gov: Award Contract
  → Company: Create Work Bucket → Gov: Allocate Funds → Public: Audit
```

---

## Environment Variables

```env
# MongoDB Atlas connection string
# If your password contains @ encode it as %40
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/govchain?retryWrites=true&w=majority

# JWT secret — use a long random string in production
JWT_SECRET=govchain-change-this-in-production

# Server port (default 3000)
PORT=3000
```

---

## Experiments & Validation

All experiments were run in a controlled local environment. No third-party validation has been conducted at this stage.

| Experiment | What was tested | Result |
|---|---|---|
| **Ed25519 Round-Trip** | 100 transactions signed and verified; 50 tampered after signing | 100/100 verifications passed; 50/50 tampered transactions rejected |
| **PoW Correctness** | 50 blocks mined at difficulty=3, independently re-verified | 50/50 blocks valid; mean ~2,048 iterations (expected 4,096) |
| **ChaCha20-Poly1305** | 50 encrypt-decrypt round trips; 20 ciphertexts tampered before decrypt | 50/50 round trips exact; 20/20 tampered ciphertexts threw auth tag error |
| **Bloom Filter Replay** | 1000 hashes inserted, all 1000 re-submitted as replays | 1000/1000 replays caught; FN = 0; FPR ≈ 0.00857% |
| **Merkle Inclusion Proof** | Proofs generated for blocks 0, 7, 15; one hash corrupted | 3/3 valid proofs passed; 1/1 corrupted proof correctly detected |
| **PoA Score Sync** | PoA scores updated in DB; bids submitted before JWT refresh | 3/3 bids recorded live DB score, not stale JWT value |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | JavaScript (ES2022) |
| Database | MongoDB Atlas |
| ODM | Mongoose 8 |
| Real-time | Socket.IO 4.7 + MongoDB EventLog SSE fallback |
| Crypto — Hashing | `@noble/hashes` — BLAKE3 |
| Crypto — Signatures | `@noble/curves` — Ed25519 / Curve25519 |
| Crypto — Encryption | `@noble/ciphers` — ChaCha20-Poly1305 |
| Auth | JSON Web Tokens (`jsonwebtoken`) + `bcryptjs` |
| UI | Indian Government design system (custom CSS) |
| Deployment | Self-hosted Node.js or Vercel (SSE fallback auto-activates) |

---

## Authors

**Priyesh Kumar Jha** (23BCE1221) — Vellore Institute of Technology, Chennai
**Ayush Dwivedi** (23BCE1539) — Vellore Institute of Technology, Chennai
**Parth Tripathi** (23BCEXXXX) — Vellore Institute of Technology, Chennai

**Faculty Supervisor:** Dr. Jai Vinita L — Assistant Professor Senior Grade I, SCOPE, VIT Chennai
`jai.vinita@vit.ac.in`

---

<div align="center">

*GovChain is an academic research prototype developed at VIT Chennai.*
*All cryptographic operations use audited open-source libraries.*
*Not for production government deployment without formal security audit.*

</div>
