# Encrypted Wordle - Privacy-Preserving Game

This project implements a Wordle game where both the solution and the guesses are encrypted on-chain using **Fully Homomorphic Encryption (FHE)** via Zama's FHEVM.

## Project Structure

- `/contracts`: The `EncryptedWordle.sol` smart contract.
- `/frontend`: The React + Vite frontend application.
- `hardhat.config.ts`: Configured for Zama Sepolia and Local development.

## Getting Started

### 1. Smart Contract

The environment is already configured and compiled. 

To deploy to Zama Sepolia (when RPC is available):
```bash
npx hardhat run scripts/deploy.js --network zama_sepolia
```

### 2. Frontend

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open the provided URL in your browser and connect MetaMask to **Zama Sepolia**.

## How it works (FHE)

1. **Solution**: The owner sets an encrypted 5-letter word on the contract.
2. **Guessing**: When a player submits a guess, each letter is encrypted locally in the browser using `fhevmjs`.
3. **Execution**: The contract compares the encrypted guess against the encrypted solution using `FHE.eq`, `FHE.or`, and `FHE.select` inside the EVM ciphertext domain.
4. **Feedback**: The result (0: Absent, 1: Present, 2: Correct) is stored as an encrypted value. 
5. **Decryption**: The UI fetches the encrypted feedback and decrypts it (using a reencryption request) to show the colors.

## Troubleshooting

### Compiler Issues
We have patched the Hardhat downloader to resolve network blocks on Node 23. If you run `npx hardhat clean`, you may need to re-run the local patching script if the download fails again.
