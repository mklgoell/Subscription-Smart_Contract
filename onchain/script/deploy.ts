import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying with: ${deployer.address} on ${network.name}`);

  const Subscriptions = await ethers.getContractFactory("Subscriptions");
  const subs = await Subscriptions.deploy();
  await subs.waitForDeployment();
  const address = await subs.getAddress();
  console.log("Subscriptions deployed:", address);

  const USDT_ADDRESS = process.env.USDT_ADDRESS || "0x0000000000000000000000000000000000000000";
  const MERCHANT_ADDRESS = process.env.MERCHANT_ADDRESS || deployer.address;

  const out = {
    chainId: (await deployer.provider!.getNetwork()).chainId.toString(),
    network: network.name,
    SUBSCRIPTIONS_ADDRESS: address,
    USDT_ADDRESS,
    MERCHANT_ADDRESS,
    deployedBy: deployer.address,
    deployedAt: new Date().toISOString()
  } as const;

  const outDir = path.join(__dirname);
  const outPath = path.join(outDir, "addresses.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log("Wrote:", outPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

