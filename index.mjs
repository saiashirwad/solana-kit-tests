import {
  appendTransactionMessageInstructions,
  compileTransaction,
  createKeyPairFromPrivateKeyBytes,
  createNoopSigner,
  createTransactionMessage,
  getAddressFromPublicKey,
  getBase64EncodedWireTransaction,
  partiallySignTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from "@solana/kit"
import { getSetComputeUnitLimitInstruction, getSetComputeUnitPriceInstruction } from "@solana-program/compute-budget"
import { getAddMemoInstruction } from "@solana-program/memo"
import { findAssociatedTokenPda, getTransferCheckedInstruction } from "@solana-program/token"

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
const RECIPIENT = "6dNVSbxQBGeUncBSMBg5jGN4hJdaBhCPWyq4chSZq9dm"
const BLOCKHASH = "11111111111111111111111111111111"

const arr = (bytes) => "[" + Array.from(bytes).join(", ") + "]"
const addressFromSeedFill = async (fill) =>
  getAddressFromPublicKey((await createKeyPairFromPrivateKeyBytes(new Uint8Array(32).fill(fill))).publicKey)

const seed = new Uint8Array(32).map((_, index) => index)
const keyPair = await createKeyPairFromPrivateKeyBytes(seed)
const signer = await getAddressFromPublicKey(keyPair.publicKey)
const feePayer = await addressFromSeedFill(9)

const [signerAta] = await findAssociatedTokenPda({ owner: signer, tokenProgram: TOKEN_PROGRAM, mint: USDC_MINT })
const [recipientAta] = await findAssociatedTokenPda({ owner: RECIPIENT, tokenProgram: TOKEN_PROGRAM, mint: USDC_MINT })

let subMaxBump
for (let fill = 0; fill < 256 && subMaxBump === undefined; fill++) {
  const owner = await addressFromSeedFill(fill)
  const [ata, bump] = await findAssociatedTokenPda({ owner, tokenProgram: TOKEN_PROGRAM, mint: USDC_MINT })
  if (bump < 255) subMaxBump = { owner, ata, bump }
}

const limit = getSetComputeUnitLimitInstruction({ units: 20000 })
const price = getSetComputeUnitPriceInstruction({ microLamports: 1n })
const memo = getAddMemoInstruction({ memo: "crosshatch" })
const transfer = getTransferCheckedInstruction({
  source: signerAta,
  mint: USDC_MINT,
  destination: recipientAta,
  authority: createNoopSigner(signer),
  amount: 1000000n,
  decimals: 6,
})

const message = pipe(
  createTransactionMessage({ version: 0 }),
  (tx) => setTransactionMessageFeePayer(feePayer, tx),
  (tx) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: BLOCKHASH, lastValidBlockHeight: 0n }, tx),
  (tx) =>
    appendTransactionMessageInstructions(
      [
        getSetComputeUnitLimitInstruction({ units: 20000 }),
        getSetComputeUnitPriceInstruction({ microLamports: 1n }),
        transfer,
        getAddMemoInstruction({ memo: "crosshatch" }),
      ],
      tx,
    ),
)
const signed = await partiallySignTransaction([keyPair], compileTransaction(message))

console.log("KIT_SIGNER            =", signer)
console.log("FEE_PAYER             =", feePayer)
console.log("KIT_SIGNER_ATA        =", signerAta)
console.log("KIT_RECIPIENT_ATA     =", recipientAta)
console.log("SUB_MAX_BUMP          =", JSON.stringify(subMaxBump))
console.log("computeUnitLimit.data =", arr(limit.data))
console.log("computeUnitPrice.data =", arr(price.data))
console.log("memo.data             =", arr(memo.data))
console.log("memo.accounts         =", JSON.stringify(memo.accounts))
console.log("transfer.data         =", arr(transfer.data))
console.log("transfer.accounts     =", JSON.stringify(transfer.accounts.map(({ address, role }) => ({ address, role }))))
console.log("WIRE_BASE64           =", getBase64EncodedWireTransaction(signed))
