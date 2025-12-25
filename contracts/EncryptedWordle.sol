// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import "@fhevm/solidity/lib/FHE.sol";

contract EncryptedWordle {
    // The hidden solution (5 encrypted characters)
    euint8[5] private solution;
    
    address public owner;
    bool public isInitialized;

    // Track user's latest result: 5 codes (0=Gray, 1=Yellow, 2=Green)
    mapping(address => euint8[5]) public lastResult;
    
    // Track if user has played
    mapping(address => bool) public hasPlayed;

    event GameStarted(address indexed user);
    event GuessSubmitted(address indexed user);

    constructor() {
        owner = msg.sender;
    }

    // Admin sets the solution (passed as 5 encrypted bytes handles)
    function setSolution(bytes32[5] calldata encryptedChars) external {
        require(msg.sender == owner, "Only owner");
        for (uint i = 0; i < 5; i++) {
            solution[i] = euint8.wrap(encryptedChars[i]);
        }
        isInitialized = true;
    }

    // Submit a 5-letter guess
    function submitGuess(bytes32[5] calldata encryptedGuess) external {
        require(isInitialized, "Game not initialized");
        
        euint8[5] memory g;
        for (uint i = 0; i < 5; i++) {
            g[i] = euint8.wrap(encryptedGuess[i]);
        }

        euint8 TWO = FHE.asEuint8(2); // Green
        euint8 ONE = FHE.asEuint8(1); // Yellow
        euint8 ZERO = FHE.asEuint8(0); // Gray

        // Compute result for each position
        for (uint i = 0; i < 5; i++) {
            // 1. Check Green (Exact Match)
            ebool isGreen = FHE.eq(g[i], solution[i]);
            
            // 2. Check Yellow (Exists anywhere)
            // Note: This is a simplified "Yellow" logic (does not handle duplicate counts perfectly)
            // But sufficient for a Demo.
            ebool exists = FHE.asEbool(false);
            for (uint j = 0; j < 5; j++) {
                 ebool matchChar = FHE.eq(g[i], solution[j]);
                 exists = FHE.or(exists, matchChar);
            }
            
            // 3. Determine Color Code
            // If Green -> 2
            // Else If Exists -> 1
            // Else -> 0
            euint8 code = FHE.select(isGreen, TWO, FHE.select(exists, ONE, ZERO));
            
            // 4. Store and Allow Access
            lastResult[msg.sender][i] = code;
            FHE.allow(lastResult[msg.sender][i], msg.sender);
        }
        
        hasPlayed[msg.sender] = true;
        emit GuessSubmitted(msg.sender);
    }
    
    // View function to help frontend re-encrypt the result
    // Returns 5 handles suitable for re-encryption
    function getLastResult() external view returns (bytes32[5] memory) {
        bytes32[5] memory handles;
        for (uint i = 0; i < 5; i++) {
            handles[i] = euint8.unwrap(lastResult[msg.sender][i]);
        }
        return handles;
    }
}
