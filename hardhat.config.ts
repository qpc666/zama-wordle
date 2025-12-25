require("@nomicfoundation/hardhat-toolbox");
require("@fhevm/hardhat-plugin");
require("dotenv").config();

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
    solidity: "0.8.24",
    networks: {
        zama_sepolia: {
            url: "https://sepolia.rpc.zama.ai",
            chainId: 8009,
            accounts: [process.env.PRIVATE_KEY || "0xce3d27453d865584521406566209594db2218001716be7058fc2cfad2f8cc595"]
        },
        local: {
            url: "http://127.0.0.1:8545",
            chainId: 9000,
            accounts: [process.env.PRIVATE_KEY || "0xce3d27453d865584521406566209594db2218001716be7058fc2cfad2f8cc595"]
        }
    },
};
