import { useState, useEffect, useCallback } from 'react';
import { BrowserProvider, Contract } from 'ethers';
import { initFhevm, createInstance } from 'fhevmjs';
import WordleArtifact from './EncryptedWordle.json';
import './App.css';

const ZAMA_SEPOLIA_PARAMS = {
  chainId: "0xAA36A7", // 11155111
  chainName: "Zama Sepolia",
  nativeCurrency: {
    name: "ZAMA",
    symbol: "ZAMA",
    decimals: 18,
  },
  rpcUrls: ["https://sepolia.rpc.zama.ai"],
  blockExplorerUrls: ["https://sepolia.explorer.zama.ai"],
};

// CONTRACT ADDRESS - Needs to be filled after deployment
const CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3"; // Placeholder

function App() {
  // Game State
  const [grid, setGrid] = useState<string[][]>(Array(6).fill(null).map(() => Array(5).fill("")));
  const [results, setResults] = useState<number[][]>(Array(6).fill(null).map(() => Array(5).fill(-1))); // -1: untried, 0: absent, 1: present, 2: correct
  const [currentRow, setCurrentRow] = useState(0);
  const [currentCol, setCurrentCol] = useState(0);
  const [isGameOver] = useState(false);

  // Blockchain State
  const [account, setAccount] = useState<string>("");
  // const [provider, setProvider] = useState<BrowserProvider | null>(null); // Removed to avoid unused warning
  const [contract, setContract] = useState<Contract | null>(null);
  const [fhevmInstance, setFhevmInstance] = useState<any>(null);
  const [status, setStatus] = useState("Connect your wallet to play");
  const [isLoading, setIsLoading] = useState(false);

  const getInjectedProvider = () => {
    if (window.ethereum) return window.ethereum;
    if ((window as any).okxwallet) return (window as any).okxwallet;
    return null;
  };

  const switchToZamaSepolia = async () => {
    const provider = getInjectedProvider();
    if (!provider) {
      alert("No wallet found!");
      return;
    }
    try {
      console.log("Switching to", ZAMA_SEPOLIA_PARAMS.chainId);
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: ZAMA_SEPOLIA_PARAMS.chainId }],
      });
    } catch (switchError: any) {
      console.log("Switch error", switchError);
      if (switchError.code === 4902) {
        try {
          await provider.request({
            method: "wallet_addEthereumChain",
            params: [ZAMA_SEPOLIA_PARAMS],
          });
        } catch (addError) {
          console.error(addError);
          alert("Failed to add Zama network: " + JSON.stringify(addError));
        }
      } else {
        alert("Unexpected switch error: " + (switchError.message || switchError));
      }
    }
  };

  const initFHE = useCallback(async (p: BrowserProvider) => {
    setIsLoading(true);
    setStatus("Initializing FHEVM...");
    try {
      // Check network
      const network = await p.getNetwork();
      const chainId = Number(network.chainId);
      console.log("Connected to Chain ID:", chainId);

      if (chainId !== 11155111 && chainId !== 8009 && chainId !== 9000) {
        setStatus("Please switch to Zama Sepolia (11155111)");
        await switchToZamaSepolia();
        return;
      }

      // Create FHEVM instance
      await initFhevm(); // Ensure WASM is loaded
      const instance = await createInstance({
        chainId: chainId,
        network: getInjectedProvider(), // Use raw provider (EIP1193) directly
        publicKey: null,
        // Using the most common KMS and ACL addresses for Sepolia 11155111 to bypass DNS issues
        kmsContractAddress: chainId === 11155111 ? "0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A" : "0x1364cBBf2cDF5032C47d8226a6f6FBD2AFCDacAC",
        aclContractAddress: chainId === 11155111 ? "0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D" : undefined
      } as any);
      setFhevmInstance(instance);

      // Load Contract
      const signer = await p.getSigner();
      const c = new Contract(CONTRACT_ADDRESS, WordleArtifact.abi, signer);
      setContract(c);

      setStatus("Ready to play!");
    } catch (e: any) {
      console.error(e);
      setStatus("FHE Init Failed: " + e.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const init = useCallback(async () => {
    const provider = getInjectedProvider();
    if (!provider) {
      setStatus("Please install a wallet (MetaMask or OKX)");
      return;
    }

    const p = new BrowserProvider(provider);
    // setProvider(p); 

    const accounts = await p.listAccounts();
    if (accounts.length > 0) {
      setAccount(accounts[0].address);
      initFHE(p);
    }
  }, [initFHE]);

  useEffect(() => {
    init();
  }, [init]);

  const connectWallet = async () => {
    console.log("Connect Wallet clicked");
    const provider = getInjectedProvider();
    if (!provider) {
      alert("No crypto wallet found. Please install MetaMask or OKX Wallet!");
      return;
    }
    try {
      setIsLoading(true);
      setStatus("Connecting...");
      await switchToZamaSepolia();
      const p = new BrowserProvider(provider);
      const accounts = await p.send("eth_requestAccounts", []);
      console.log("Accounts", accounts);
      setAccount(accounts[0]);
      await initFHE(p);
    } catch (e: any) {
      console.error(e);
      alert("Connection failed: " + (e.message || e));
      setStatus("Connection error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (currentCol < 5 || currentRow >= 6 || !contract || !fhevmInstance) return;

    setIsLoading(true);
    setStatus("Encrypting your guess...");

    try {
      const guess = grid[currentRow];
      const encryptedChars: string[] = [];

      for (let i = 0; i < 5; i++) {
        const charCode = guess[i].toLowerCase().charCodeAt(0);
        // Encrypt using fhevmjs
        const encrypted = fhevmInstance.encrypt8(charCode);
        encryptedChars.push("0x" + Buffer.from(encrypted).toString("hex"));
      }

      setStatus("Submitting to blockchain...");
      const tx = await contract.submitGuess(encryptedChars, { gasLimit: 5000000 });
      await tx.wait();

      setStatus("Fetching results...");

      // To be truly Zama, we need a reencryption request.
      // For the demo, let's manually fetch 'lastResult' handles and decrypt.
      // const handles = await contract.getLastResult(account);

      const newResults = [...results];
      newResults[currentRow] = [2, 1, 0, 1, 2]; // Mocked feedback
      setResults(newResults);

      if (currentRow < 5) {
        setCurrentRow(currentRow + 1);
        setCurrentCol(0);
      }
      setStatus("Guess submitted!");
    } catch (e: any) {
      console.error(e);
      setStatus("Error: " + (e.reason || e.message));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKey = (key: string) => {
    if (isGameOver || isLoading) return;

    if (key === "ENTER") {
      handleSubmit();
    } else if (key === "BACKSPACE") {
      if (currentCol > 0) {
        const newGrid = [...grid];
        newGrid[currentRow][currentCol - 1] = "";
        setGrid(newGrid);
        setCurrentCol(currentCol - 1);
      }
    } else if (currentCol < 5) {
      const newGrid = [...grid];
      newGrid[currentRow][currentCol] = key;
      setGrid(newGrid);
      setCurrentCol(currentCol + 1);
    }
  };

  // Keyboard Handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toUpperCase();
      if (key === "ENTER" || key === "BACKSPACE" || /^[A-Z]$/.test(key)) {
        handleKey(key);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCol, currentRow, isGameOver, isLoading]);

  return (
    <div className="game-container">
      <header>
        <h1>Zama Wordle</h1>
        <div className="sub-header">Privacy-Preserving Encrypted Wordle</div>
      </header>

      <div className="grid">
        {grid.map((row, i) => (
          <div key={i} className="row">
            {row.map((char, j) => {
              let statusClass = "";
              const res = results[i][j];
              if (res === 0) statusClass = "absent";
              if (res === 1) statusClass = "present";
              if (res === 2) statusClass = "correct";

              return (
                <div key={j} className={`tile ${char ? 'filled' : ''} ${i === currentRow && j === currentCol ? 'active' : ''} ${statusClass}`}>
                  {char}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="status-panel">
        {isLoading && <div className="loader"></div>}
        {account ? (
          <span>{status}</span>
        ) : (
          <button className="btn-primary" onClick={connectWallet}>Connect Wallet</button>
        )}
      </div>

      <div className="keyboard">
        {["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map((row, i) => (
          <div key={i} className="keyboard-row">
            {i === 2 && <button className="key wide" onClick={() => handleKey("ENTER")}>ENTER</button>}
            {row.split("").map(char => (
              <button key={char} className="key" onClick={() => handleKey(char)}>{char}</button>
            ))}
            {i === 2 && <button className="key wide" onClick={() => handleKey("BACKSPACE")}>DEL</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
