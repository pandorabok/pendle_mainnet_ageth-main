import assert from 'assert'
import { before, describe, test } from 'node:test'
import { TestProcessorServer, firstCounterValue } from '@sentio/sdk/testing'
import { mockTransferLog } from '@sentio/sdk/eth/builtin/erc20'

describe('Test Processor', () => {
  const service = new TestProcessorServer(() => import('./processor.js'))

  before(async () => {
    await service.start()
  })

  test('has valid config', async () => {
    const config = await service.getConfig({})
    assert(config.contractConfigs.length > 0)
  })

  test('check transfer event handling', async () => {
    const resp = await service.eth.testLog(
      mockTransferLog('0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', {
        from: '0x0000000000000000000000000000000000000000',
        to: '0xb329e39ebefd16f40d38f07643652ce17ca5bac1',
        value: 10n ** 18n * 10n
      })
    )

    const tokenCounter = firstCounterValue(resp.result, 'token')
    assert.equal(tokenCounter, 10n)
  })
})
import { ERC20Processor } from '@sentio/sdk/eth/builtin'
import { PENDLE_POOL_ADDRESSES, CONFIG, MISC_CONSTS } from './consts.js'
import { handleSYTransfer, takeSYSnapshot } from './handlers/SY.js'
import { PendleYieldTokenProcessor } from './types/eth/pendleyieldtoken.js'
import { handleYTTransfer, takeYTSnapshot } from './handlers/YT.js'
import { PendleMarketProcessor, getPendleMarketContractOnContext } from './types/eth/pendlemarket.js'
import { addLpUsers, handleLPTransfer, takeLPSnapshot } from './handlers/LP.js'
import { EQBBaseRewardProcessor } from './types/eth/eqbbasereward.js'
import { GLOBAL_CONFIG } from "@sentio/runtime";
import { getSumShareMapping, getTargetedBlock, getTargetedTimestamp, getUnixTimestamp } from './helper.js'
import { EthContext } from '@sentio/sdk/eth'

GLOBAL_CONFIG.execution = {
  sequential: true,
};

async function takeGlobalSnapshot(ctx: EthContext, blockNumber: number, timestamp: number) {
  const userShares = getSumShareMapping(
    await takeYTSnapshot(ctx, blockNumber),
    await takeLPSnapshot(ctx, blockNumber)
  );
  for (const user in userShares) {
    ctx.eventLogger.emit("UserHourlyShare", {
      user,
      share: userShares[user],
      recordedAtTimestamp: timestamp,
      recordedAtBlock: blockNumber,
    })
  }

  ctx.eventLogger.emit("HourlyUpdateBlock", {
    recordedAtTimestamp: timestamp,
    recordedAtBlock: blockNumber,
  })
}

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.SY,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool SY",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleSYTransfer(evt, ctx);
})


PendleYieldTokenProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.YT,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool YT",
  network: CONFIG.BLOCKCHAIN

}).onEventTransfer(async (evt, ctx) => {
  await handleYTTransfer(evt, ctx);
})

PendleMarketProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.LP,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool LP",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleLPTransfer(evt, ctx);
}).onTimeInterval(async (blk, ctx) => {
  const timestamp = getUnixTimestamp(ctx.timestamp);
  const targetedTimestamp = getTargetedTimestamp(timestamp);  
  if (timestamp - targetedTimestamp > 10 * 60) {
    return;
  }
  const targetedBlock = await getTargetedBlock(ctx, targetedTimestamp);
  if (targetedBlock < PENDLE_POOL_ADDRESSES.START_BLOCK) {
    return;
  }
  await takeGlobalSnapshot(ctx, targetedBlock, targetedTimestamp);
}, 10, 10); // one hour

EQBBaseRewardProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.EQB_STAKING,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Equilibria Base Reward",
  network: CONFIG.BLOCKCHAIN
}).onEventStaked(async (evt, ctx) => {
  await addLpUsers(evt.args._user);
})

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.PENPIE_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Penpie Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});


ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.STAKEDAO_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Stakedao Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});
import { ERC20Processor } from '@sentio/sdk/eth/builtin'
import { PENDLE_POOL_ADDRESSES, CONFIG, MISC_CONSTS } from './consts.js'
import { handleSYTransfer, takeSYSnapshot } from './handlers/SY.js'
import { PendleYieldTokenProcessor } from './types/eth/pendleyieldtoken.js'
import { handleYTTransfer, takeYTSnapshot } from './handlers/YT.js'
import { PendleMarketProcessor, getPendleMarketContractOnContext } from './types/eth/pendlemarket.js'
import { addLpUsers, handleLPTransfer, takeLPSnapshot } from './handlers/LP.js'
import { EQBBaseRewardProcessor } from './types/eth/eqbbasereward.js'
import { GLOBAL_CONFIG } from "@sentio/runtime";
import { getSumShareMapping, getTargetedBlock, getTargetedTimestamp, getUnixTimestamp } from './helper.js'
import { EthContext } from '@sentio/sdk/eth'

GLOBAL_CONFIG.execution = {
  sequential: true,
};

async function takeGlobalSnapshot(ctx: EthContext, blockNumber: number, timestamp: number) {
  const userShares = getSumShareMapping(
    await takeYTSnapshot(ctx, blockNumber),
    await takeLPSnapshot(ctx, blockNumber)
  );
  for (const user in userShares) {
    ctx.eventLogger.emit("UserHourlyShare", {
      user,
      share: userShares[user],
      recordedAtTimestamp: timestamp,
      recordedAtBlock: blockNumber,
    })
  }

  ctx.eventLogger.emit("HourlyUpdateBlock", {
    recordedAtTimestamp: timestamp,
    recordedAtBlock: blockNumber,
  })
}

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.SY,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool SY",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleSYTransfer(evt, ctx);
})


PendleYieldTokenProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.YT,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool YT",
  network: CONFIG.BLOCKCHAIN

}).onEventTransfer(async (evt, ctx) => {
  await handleYTTransfer(evt, ctx);
})

PendleMarketProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.LP,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool LP",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleLPTransfer(evt, ctx);
}).onTimeInterval(async (blk, ctx) => {
  const timestamp = getUnixTimestamp(ctx.timestamp);
  const targetedTimestamp = getTargetedTimestamp(timestamp);  
  if (timestamp - targetedTimestamp > 10 * 60) {
    return;
  }
  const targetedBlock = await getTargetedBlock(ctx, targetedTimestamp);
  if (targetedBlock < PENDLE_POOL_ADDRESSES.START_BLOCK) {
    return;
  }
  await takeGlobalSnapshot(ctx, targetedBlock, targetedTimestamp);
}, 10, 10); // one hour

EQBBaseRewardProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.EQB_STAKING,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Equilibria Base Reward",
  network: CONFIG.BLOCKCHAIN
}).onEventStaked(async (evt, ctx) => {
  await addLpUsers(evt.args._user);
})

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.PENPIE_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Penpie Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});


ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.STAKEDAO_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Stakedao Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});

import { ERC20Processor } from '@sentio/sdk/eth/builtin'
import { PENDLE_POOL_ADDRESSES, CONFIG, MISC_CONSTS } from './consts.js'
import { handleSYTransfer, takeSYSnapshot } from './handlers/SY.js'
import { PendleYieldTokenProcessor } from './types/eth/pendleyieldtoken.js'
import { handleYTTransfer, takeYTSnapshot } from './handlers/YT.js'
import { PendleMarketProcessor, getPendleMarketContractOnContext } from './types/eth/pendlemarket.js'
import { addLpUsers, handleLPTransfer, takeLPSnapshot } from './handlers/LP.js'
import { EQBBaseRewardProcessor } from './types/eth/eqbbasereward.js'
import { GLOBAL_CONFIG } from "@sentio/runtime";
import { getSumShareMapping, getTargetedBlock, getTargetedTimestamp, getUnixTimestamp } from './helper.js'
import { EthContext } from '@sentio/sdk/eth'

GLOBAL_CONFIG.execution = {
  sequential: true,
};

async function takeGlobalSnapshot(ctx: EthContext, blockNumber: number, timestamp: number) {
  const userShares = getSumShareMapping(
    await takeYTSnapshot(ctx, blockNumber),
    await takeLPSnapshot(ctx, blockNumber)
  );
  for (const user in userShares) {
    ctx.eventLogger.emit("UserHourlyShare", {
      user,
      share: userShares[user],
      recordedAtTimestamp: timestamp,
      recordedAtBlock: blockNumber,
    })
  }

  ctx.eventLogger.emit("HourlyUpdateBlock", {
    recordedAtTimestamp: timestamp,
    recordedAtBlock: blockNumber,
  })
}

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.SY,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool SY",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleSYTransfer(evt, ctx);
})


PendleYieldTokenProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.YT,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool YT",
  network: CONFIG.BLOCKCHAIN

}).onEventTransfer(async (evt, ctx) => {
  await handleYTTransfer(evt, ctx);
})

PendleMarketProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.LP,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool LP",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleLPTransfer(evt, ctx);
}).onTimeInterval(async (blk, ctx) => {
  const timestamp = getUnixTimestamp(ctx.timestamp);
  const targetedTimestamp = getTargetedTimestamp(timestamp);  
  if (timestamp - targetedTimestamp > 10 * 60) {
    return;
  }
  const targetedBlock = await getTargetedBlock(ctx, targetedTimestamp);
  if (targetedBlock < PENDLE_POOL_ADDRESSES.START_BLOCK) {
    return;
  }
  await takeGlobalSnapshot(ctx, targetedBlock, targetedTimestamp);
}, 10, 10); // one hour

EQBBaseRewardProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.EQB_STAKING,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Equilibria Base Reward",
  network: CONFIG.BLOCKCHAIN
}).onEventStaked(async (evt, ctx) => {
  await addLpUsers(evt.args._user);
})

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.PENPIE_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Penpie Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});


ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.STAKEDAO_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Stakedao Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});
import { ERC20Processor } from '@sentio/sdk/eth/builtin'
import { PENDLE_POOL_ADDRESSES, CONFIG, MISC_CONSTS } from './consts.js'
import { handleSYTransfer, takeSYSnapshot } from './handlers/SY.js'
import { PendleYieldTokenProcessor } from './types/eth/pendleyieldtoken.js'
import { handleYTTransfer, takeYTSnapshot } from './handlers/YT.js'
import { PendleMarketProcessor, getPendleMarketContractOnContext } from './types/eth/pendlemarket.js'
import { addLpUsers, handleLPTransfer, takeLPSnapshot } from './handlers/LP.js'
import { EQBBaseRewardProcessor } from './types/eth/eqbbasereward.js'
import { GLOBAL_CONFIG } from "@sentio/runtime";
import { getSumShareMapping, getTargetedBlock, getTargetedTimestamp, getUnixTimestamp } from './helper.js'
import { EthContext } from '@sentio/sdk/eth'

GLOBAL_CONFIG.execution = {
  sequential: true,
};

async function takeGlobalSnapshot(ctx: EthContext, blockNumber: number, timestamp: number) {
  const userShares = getSumShareMapping(
    await takeYTSnapshot(ctx, blockNumber),
    await takeLPSnapshot(ctx, blockNumber)
  );
  for (const user in userShares) {
    ctx.eventLogger.emit("UserHourlyShare", {
      user,
      share: userShares[user],
      recordedAtTimestamp: timestamp,
      recordedAtBlock: blockNumber,
    })
  }

  ctx.eventLogger.emit("HourlyUpdateBlock", {
    recordedAtTimestamp: timestamp,
    recordedAtBlock: blockNumber,
  })
}

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.SY,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool SY",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleSYTransfer(evt, ctx);
})


PendleYieldTokenProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.YT,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool YT",
  network: CONFIG.BLOCKCHAIN

}).onEventTransfer(async (evt, ctx) => {
  await handleYTTransfer(evt, ctx);
})

PendleMarketProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.LP,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool LP",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleLPTransfer(evt, ctx);
}).onTimeInterval(async (blk, ctx) => {
  const timestamp = getUnixTimestamp(ctx.timestamp);
  const targetedTimestamp = getTargetedTimestamp(timestamp);  
  if (timestamp - targetedTimestamp > 10 * 60) {
    return;
  }
  const targetedBlock = await getTargetedBlock(ctx, targetedTimestamp);
  if (targetedBlock < PENDLE_POOL_ADDRESSES.START_BLOCK) {
    return;
  }
  await takeGlobalSnapshot(ctx, targetedBlock, targetedTimestamp);
}, 10, 10); // one hour

EQBBaseRewardProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.EQB_STAKING,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Equilibria Base Reward",
  network: CONFIG.BLOCKCHAIN
}).onEventStaked(async (evt, ctx) => {
  await addLpUsers(evt.args._user);
})

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.PENPIE_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Penpie Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});


ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.STAKEDAO_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Stakedao Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});

import { ERC20Processor } from '@sentio/sdk/eth/builtin'
import { PENDLE_POOL_ADDRESSES, CONFIG, MISC_CONSTS } from './consts.js'
import { handleSYTransfer, takeSYSnapshot } from './handlers/SY.js'
import { PendleYieldTokenProcessor } from './types/eth/pendleyieldtoken.js'
import { handleYTTransfer, takeYTSnapshot } from './handlers/YT.js'
import { PendleMarketProcessor, getPendleMarketContractOnContext } from './types/eth/pendlemarket.js'
import { addLpUsers, handleLPTransfer, takeLPSnapshot } from './handlers/LP.js'
import { EQBBaseRewardProcessor } from './types/eth/eqbbasereward.js'
import { GLOBAL_CONFIG } from "@sentio/runtime";
import { getSumShareMapping, getTargetedBlock, getTargetedTimestamp, getUnixTimestamp } from './helper.js'
import { EthContext } from '@sentio/sdk/eth'

GLOBAL_CONFIG.execution = {
  sequential: true,
};

async function takeGlobalSnapshot(ctx: EthContext, blockNumber: number, timestamp: number) {
  const userShares = getSumShareMapping(
    await takeYTSnapshot(ctx, blockNumber),
    await takeLPSnapshot(ctx, blockNumber)
  );
  for (const user in userShares) {
    ctx.eventLogger.emit("UserHourlyShare", {
      user,
      share: userShares[user],
      recordedAtTimestamp: timestamp,
      recordedAtBlock: blockNumber,
    })
  }

  ctx.eventLogger.emit("HourlyUpdateBlock", {
    recordedAtTimestamp: timestamp,
    recordedAtBlock: blockNumber,
  })
}

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.SY,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool SY",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleSYTransfer(evt, ctx);
})


PendleYieldTokenProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.YT,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool YT",
  network: CONFIG.BLOCKCHAIN

}).onEventTransfer(async (evt, ctx) => {
  await handleYTTransfer(evt, ctx);
})

PendleMarketProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.LP,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool LP",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleLPTransfer(evt, ctx);
}).onTimeInterval(async (blk, ctx) => {
  const timestamp = getUnixTimestamp(ctx.timestamp);
  const targetedTimestamp = getTargetedTimestamp(timestamp);  
  if (timestamp - targetedTimestamp > 10 * 60) {
    return;
  }
  const targetedBlock = await getTargetedBlock(ctx, targetedTimestamp);
  if (targetedBlock < PENDLE_POOL_ADDRESSES.START_BLOCK) {
    return;
  }
  await takeGlobalSnapshot(ctx, targetedBlock, targetedTimestamp);
}, 10, 10); // one hour

EQBBaseRewardProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.EQB_STAKING,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Equilibria Base Reward",
  network: CONFIG.BLOCKCHAIN
}).onEventStaked(async (evt, ctx) => {
  await addLpUsers(evt.args._user);
})

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.PENPIE_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Penpie Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});


ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.STAKEDAO_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Stakedao Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});
import { ERC20Processor } from '@sentio/sdk/eth/builtin'
import { PENDLE_POOL_ADDRESSES, CONFIG, MISC_CONSTS } from './consts.js'
import { handleSYTransfer, takeSYSnapshot } from './handlers/SY.js'
import { PendleYieldTokenProcessor } from './types/eth/pendleyieldtoken.js'
import { handleYTTransfer, takeYTSnapshot } from './handlers/YT.js'
import { PendleMarketProcessor, getPendleMarketContractOnContext } from './types/eth/pendlemarket.js'
import { addLpUsers, handleLPTransfer, takeLPSnapshot } from './handlers/LP.js'
import { EQBBaseRewardProcessor } from './types/eth/eqbbasereward.js'
import { GLOBAL_CONFIG } from "@sentio/runtime";
import { getSumShareMapping, getTargetedBlock, getTargetedTimestamp, getUnixTimestamp } from './helper.js'
import { EthContext } from '@sentio/sdk/eth'

GLOBAL_CONFIG.execution = {
  sequential: true,
};

async function takeGlobalSnapshot(ctx: EthContext, blockNumber: number, timestamp: number) {
  const userShares = getSumShareMapping(
    await takeYTSnapshot(ctx, blockNumber),
    await takeLPSnapshot(ctx, blockNumber)
  );
  for (const user in userShares) {
    ctx.eventLogger.emit("UserHourlyShare", {
      user,
      share: userShares[user],
      recordedAtTimestamp: timestamp,
      recordedAtBlock: blockNumber,
    })
  }

  ctx.eventLogger.emit("HourlyUpdateBlock", {
    recordedAtTimestamp: timestamp,
    recordedAtBlock: blockNumber,
  })
}

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.SY,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool SY",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleSYTransfer(evt, ctx);
})


PendleYieldTokenProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.YT,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool YT",
  network: CONFIG.BLOCKCHAIN

}).onEventTransfer(async (evt, ctx) => {
  await handleYTTransfer(evt, ctx);
})

PendleMarketProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.LP,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool LP",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleLPTransfer(evt, ctx);
}).onTimeInterval(async (blk, ctx) => {
  const timestamp = getUnixTimestamp(ctx.timestamp);
  const targetedTimestamp = getTargetedTimestamp(timestamp);  
  if (timestamp - targetedTimestamp > 10 * 60) {
    return;
  }
  const targetedBlock = await getTargetedBlock(ctx, targetedTimestamp);
  if (targetedBlock < PENDLE_POOL_ADDRESSES.START_BLOCK) {
    return;
  }
  await takeGlobalSnapshot(ctx, targetedBlock, targetedTimestamp);
}, 10, 10); // one hour

EQBBaseRewardProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.EQB_STAKING,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Equilibria Base Reward",
  network: CONFIG.BLOCKCHAIN
}).onEventStaked(async (evt, ctx) => {
  await addLpUsers(evt.args._user);
})

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.PENPIE_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Penpie Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});


ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.STAKEDAO_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Stakedao Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});

import { ERC20Processor } from '@sentio/sdk/eth/builtin'
import { PENDLE_POOL_ADDRESSES, CONFIG, MISC_CONSTS } from './consts.js'
import { handleSYTransfer, takeSYSnapshot } from './handlers/SY.js'
import { PendleYieldTokenProcessor } from './types/eth/pendleyieldtoken.js'
import { handleYTTransfer, takeYTSnapshot } from './handlers/YT.js'
import { PendleMarketProcessor, getPendleMarketContractOnContext } from './types/eth/pendlemarket.js'
import { addLpUsers, handleLPTransfer, takeLPSnapshot } from './handlers/LP.js'
import { EQBBaseRewardProcessor } from './types/eth/eqbbasereward.js'
import { GLOBAL_CONFIG } from "@sentio/runtime";
import { getSumShareMapping, getTargetedBlock, getTargetedTimestamp, getUnixTimestamp } from './helper.js'
import { EthContext } from '@sentio/sdk/eth'

GLOBAL_CONFIG.execution = {
  sequential: true,
};

async function takeGlobalSnapshot(ctx: EthContext, blockNumber: number, timestamp: number) {
  const userShares = getSumShareMapping(
    await takeYTSnapshot(ctx, blockNumber),
    await takeLPSnapshot(ctx, blockNumber)
  );
  for (const user in userShares) {
    ctx.eventLogger.emit("UserHourlyShare", {
      user,
      share: userShares[user],
      recordedAtTimestamp: timestamp,
      recordedAtBlock: blockNumber,
    })
  }

  ctx.eventLogger.emit("HourlyUpdateBlock", {
    recordedAtTimestamp: timestamp,
    recordedAtBlock: blockNumber,
  })
}

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.SY,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool SY",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleSYTransfer(evt, ctx);
})


PendleYieldTokenProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.YT,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool YT",
  network: CONFIG.BLOCKCHAIN

}).onEventTransfer(async (evt, ctx) => {
  await handleYTTransfer(evt, ctx);
})

PendleMarketProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.LP,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool LP",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleLPTransfer(evt, ctx);
}).onTimeInterval(async (blk, ctx) => {
  const timestamp = getUnixTimestamp(ctx.timestamp);
  const targetedTimestamp = getTargetedTimestamp(timestamp);  
  if (timestamp - targetedTimestamp > 10 * 60) {
    return;
  }
  const targetedBlock = await getTargetedBlock(ctx, targetedTimestamp);
  if (targetedBlock < PENDLE_POOL_ADDRESSES.START_BLOCK) {
    return;
  }
  await takeGlobalSnapshot(ctx, targetedBlock, targetedTimestamp);
}, 10, 10); // one hour

EQBBaseRewardProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.EQB_STAKING,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Equilibria Base Reward",
  network: CONFIG.BLOCKCHAIN
}).onEventStaked(async (evt, ctx) => {
  await addLpUsers(evt.args._user);
})

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.PENPIE_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Penpie Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});


ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.STAKEDAO_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Stakedao Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});
import { ERC20Processor } from '@sentio/sdk/eth/builtin'
import { PENDLE_POOL_ADDRESSES, CONFIG, MISC_CONSTS } from './consts.js'
import { handleSYTransfer, takeSYSnapshot } from './handlers/SY.js'
import { PendleYieldTokenProcessor } from './types/eth/pendleyieldtoken.js'
import { handleYTTransfer, takeYTSnapshot } from './handlers/YT.js'
import { PendleMarketProcessor, getPendleMarketContractOnContext } from './types/eth/pendlemarket.js'
import { addLpUsers, handleLPTransfer, takeLPSnapshot } from './handlers/LP.js'
import { EQBBaseRewardProcessor } from './types/eth/eqbbasereward.js'
import { GLOBAL_CONFIG } from "@sentio/runtime";
import { getSumShareMapping, getTargetedBlock, getTargetedTimestamp, getUnixTimestamp } from './helper.js'
import { EthContext } from '@sentio/sdk/eth'

GLOBAL_CONFIG.execution = {
  sequential: true,
};

async function takeGlobalSnapshot(ctx: EthContext, blockNumber: number, timestamp: number) {
  const userShares = getSumShareMapping(
    await takeYTSnapshot(ctx, blockNumber),
    await takeLPSnapshot(ctx, blockNumber)
  );
  for (const user in userShares) {
    ctx.eventLogger.emit("UserHourlyShare", {
      user,
      share: userShares[user],
      recordedAtTimestamp: timestamp,
      recordedAtBlock: blockNumber,
    })
  }

  ctx.eventLogger.emit("HourlyUpdateBlock", {
    recordedAtTimestamp: timestamp,
    recordedAtBlock: blockNumber,
  })
}

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.SY,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool SY",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleSYTransfer(evt, ctx);
})


PendleYieldTokenProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.YT,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool YT",
  network: CONFIG.BLOCKCHAIN

}).onEventTransfer(async (evt, ctx) => {
  await handleYTTransfer(evt, ctx);
})

PendleMarketProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.LP,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Pendle Pool LP",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await handleLPTransfer(evt, ctx);
}).onTimeInterval(async (blk, ctx) => {
  const timestamp = getUnixTimestamp(ctx.timestamp);
  const targetedTimestamp = getTargetedTimestamp(timestamp);  
  if (timestamp - targetedTimestamp > 10 * 60) {
    return;
  }
  const targetedBlock = await getTargetedBlock(ctx, targetedTimestamp);
  if (targetedBlock < PENDLE_POOL_ADDRESSES.START_BLOCK) {
    return;
  }
  await takeGlobalSnapshot(ctx, targetedBlock, targetedTimestamp);
}, 10, 10); // one hour

EQBBaseRewardProcessor.bind({
  address: PENDLE_POOL_ADDRESSES.EQB_STAKING,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Equilibria Base Reward",
  network: CONFIG.BLOCKCHAIN
}).onEventStaked(async (evt, ctx) => {
  await addLpUsers(evt.args._user);
})

ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.PENPIE_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Penpie Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
});


ERC20Processor.bind({
  address: PENDLE_POOL_ADDRESSES.STAKEDAO_RECEIPT_TOKEN,
  startBlock: PENDLE_POOL_ADDRESSES.START_BLOCK,
  name: "Stakedao Receipt Token",
  network: CONFIG.BLOCKCHAIN
}).onEventTransfer(async (evt, ctx) => {
  await addLpUsers(evt.args.from);
  await addLpUsers(evt.args.to);
