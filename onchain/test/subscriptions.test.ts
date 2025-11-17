import { ethers } from "hardhat";
import { expect } from "chai";

describe("Subscriptions", function () {
  it("subscribes and processes when due using mock USDT", async () => {
    const [payer, keeper, merchant] = await ethers.getSigners();

    const MockUSDT = await ethers.getContractFactory("MockUSDT");
    const usdt = await MockUSDT.deploy(ethers.parseUnits("1000", 6));
    await usdt.waitForDeployment();

    const Subscriptions = await ethers.getContractFactory("Subscriptions");
    const subs = await Subscriptions.deploy();
    await subs.waitForDeployment();

    // approve
    await (await usdt.connect(payer).approve(await subs.getAddress(), ethers.parseUnits("100", 6))).wait();

    const now = (await ethers.provider.getBlock("latest"))!.timestamp;
    const interval = 3600n * 24n * 30n; // 30d
    const amount = ethers.parseUnits("5", 6);

    await (await subs.connect(payer).subscribe(await usdt.getAddress(), merchant.address, amount, Number(interval), now)).wait();

    // not due yet
    await expect(subs.process(payer.address)).to.be.revertedWith("not due");

    // fast forward
    await ethers.provider.send("evm_increaseTime", [Number(interval)]);
    await ethers.provider.send("evm_mine", []);

    const tx = await subs.connect(keeper).process(payer.address);
    await tx.wait();

    const sub = await subs.subs(payer.address);
    expect(sub.active).to.eq(true);
    expect(Number(sub.nextCharge)).to.be.greaterThan(now);
  });
});

