const { ethers } = require("hardhat");

async function main() {
    console.log("Deploying EncryptedWordle...");

    const EncryptedWordle = await ethers.getContractFactory("EncryptedWordle");
    const wordle = await EncryptedWordle.deploy();

    await wordle.waitForDeployment();

    const address = await wordle.getAddress();
    console.log("EncryptedWordle deployed to:", address);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
