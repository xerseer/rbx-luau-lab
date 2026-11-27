(function(){
"use strict";
const T = Lab.subject({
  id:'determ', title:'Determinism & rollback', glyph:'async', level:'Advanced',
  blurb:'Simulations that give the same result every time: fixed timesteps, seeded randomness, stable iteration, quantised numbers, state hashing, replays, lockstep and rollback.'
});

T({
  id:'dt-fixed', title:'Fixed timesteps', short:'accumulate dt, step in equal slices', sig:'acc += dt; while acc >= STEP do Simulate(STEP); acc -= STEP end',
  ex:{code:`
local STEP = 1 / 30
local acc, ticks, x = 0, 0, 0

local function Simulate(dt) x += 10 * dt; ticks += 1 end

for _, frameDt in { 0.05, 0.016, 0.03, 0.02 } do
    acc += frameDt
    while acc >= STEP do
        Simulate(STEP)
        acc -= STEP
    end
end

print(ticks, string.format("%.3f", x), string.format("%.4f", acc))`,
  steps:[
    ['local STEP', 'The simulation always advances in equal slices of 1/30 s, whatever the frame rate.', {STEP:'0.0333', acc:'0'}],
    ['acc += frameDt', 'A slow 50 ms frame adds time to the accumulator…', {acc:'0.05'}],
    ['Simulate(STEP)', '…which pays for one full step, leaving the remainder for later.', {ticks:'1', acc:'0.0167'}],
    ['acc += frameDt', 'Short frames may run zero steps; long ones may run several.', {acc:'0.0327'}],
    ['Simulate(STEP)', 'After four uneven frames: three identical steps, plus the leftover time.', {ticks:'3', acc:'0.0160'}],
    ['print(ticks', 'Same frames in, same ticks out, on any machine at any FPS.', null, '3 1.000 0.0160'],
  ]},
  body:`<p>Simulating with the raw frame delta makes results depend on frame rate: physics, jumps and cooldowns behave differently at 30 and 240 FPS, and two machines never agree. A <b>fixed timestep</b> accumulates real time and advances the simulation in equal steps.</p>
<p>It's the foundation of every deterministic system: replays, lockstep multiplayer and rollback all need "step N" to mean the same thing everywhere.</p>`,
  uses:[`<b>Custom physics</b>, projectiles, fighting-game logic, racing.`,
        `<b>Server simulations</b> independent of Heartbeat jitter.`],
  gotchas:[`Cap the steps per frame, or a long hitch causes a "spiral of death" of catch-up steps.`,
           `Render by interpolating between the last two steps using <code>acc / STEP</code>, or motion looks jittery.`]
});

T({
  id:'dt-random', title:'Seeded, separate random streams', short:'Random.new(seed) per system', sig:'local lootRng = Random.new(seed); lootRng:NextInteger(1, 100)',
  ex:{code:`
local seed = 2024

local a = Random.new(seed)
local b = Random.new(seed)
print(a:NextInteger(1, 100) == b:NextInteger(1, 100))

local lootRng = Random.new(seed)
local spawnRng = Random.new(seed + 1)
local firstLoot = lootRng:NextInteger(1, 1000)
spawnRng:NextNumber() spawnRng:NextNumber()
local again = Random.new(seed):NextInteger(1, 1000)
print(firstLoot == again)`,
  steps:[
    ['local a = Random.new(seed)', 'Two generators with the <b>same seed</b>…', {a:'Random(2024)', b:'Random(2024)'}],
    ['print(a:NextInteger', '…produce exactly the same sequence.', null, 'true'],
    ['local lootRng', 'Give each system its <b>own</b> generator.', {lootRng:'Random(2024)', spawnRng:'Random(2025)'}],
    ['spawnRng:NextNumber()', 'Extra rolls in the spawn system…'],
    ['print(firstLoot == again)', '…don\'t shift the loot sequence. Separate streams stay reproducible even when one system changes.', null, 'true'],
  ]},
  body:`<p><code>math.random</code> is one shared global stream: any extra call anywhere changes every later result. For anything that must be reproducible (procedural maps, daily challenges, replays, deterministic simulation), use <code>Random.new(seed)</code> objects, <b>one per system</b>.</p>
<p>Derive seeds from stable inputs (the map seed plus a system number, or the day number) and store them, so any result can be regenerated.</p>`,
  uses:[`<b>Procedural worlds</b> shared by seed.`,
        `<b>Daily challenges</b> identical for every player.`,
        `<b>Replays</b> and bug reproduction.`],
  gotchas:[`<code>Random.new()</code> with no seed is random, so store the seed it should have had.`,
           `Calling the generator a different number of times (because of a frame-rate-dependent loop) breaks determinism.`]
});

T({
  id:'dt-order', title:'Stable iteration order', short:'pairs order is not guaranteed', sig:'sort keys, or keep an array',
  ex:{code:`
local units = { goblin = 3, archer = 1, knight = 2 }

local names = {}
for name in units do table.insert(names, name) end
table.sort(names)

local log = {}
for _, name in names do
    table.insert(log, name .. ":" .. units[name])
end
print(table.concat(log, " "))`,
  steps:[
    ['local units', 'A dictionary. Looping over it with <code>pairs</code> (or a bare <code>for … in</code>) visits keys in an order that can differ between runs, builds and machines.', {units:'{ goblin = 3, archer = 1, knight = 2 }'}],
    ['table.sort(names)', 'Collect the keys and <b>sort</b> them…', {names:'{ "archer", "goblin", "knight" }'}],
    ['for _, name in names', '…and loop over the sorted array. Now every machine processes the units in the same order.'],
    ['print(table.concat', '', null, 'archer:1 goblin:3 knight:2'],
  ]},
  body:`<p>Dictionary iteration order in Luau depends on internal hashing and insertion history. It's fine for most code, but in a deterministic simulation two machines processing the same units in different orders can produce different results (who attacks first, who gets the last item).</p>
<p>Wherever order affects results, iterate arrays, or sort the keys first.</p>`,
  uses:[`<b>Turn order</b>, combat resolution, item distribution, any simulation step.`],
  gotchas:[`Sorting every tick is costly. Keep a sorted array alongside the dictionary and update it on insert and remove.`]
});

T({
  id:'dt-quantize', title:'Quantising numbers', short:'store fixed precision, avoid float drift', sig:'math.round(x * 1000) / 1000  ·  or integers in milli-units',
  ex:{code:`
local sumFloat = 0
for _ = 1, 10 do sumFloat += 0.1 end
print(sumFloat == 1, string.format("%.17g", sumFloat))

local sumMilli = 0
for _ = 1, 10 do sumMilli += 100 end   -- 0.1 stored as 100 milli-units
print(sumMilli == 1000, sumMilli / 1000)`,
  steps:[
    ['for _ = 1, 10 do sumFloat', 'Ten lots of 0.1. 0.1 can\'t be stored exactly in binary.', {sumFloat:'0.9999999999999999'}],
    ['print(sumFloat == 1', 'The result is very slightly off, and equality fails.', null, 'false 0.99999999999999989'],
    ['for _ = 1, 10 do sumMilli', 'Store the same values as whole <b>milli-units</b>. Integers below 2^53 are exact.', {sumMilli:'1000'}],
    ['print(sumMilli == 1000', 'Exact every time, on every machine.', null, 'true 1'],
  ]},
  body:`<p>Floating-point maths rounds at every step. The same formula can give slightly different bits depending on operation order, and those differences grow over thousands of simulation ticks into visible desyncs.</p>
<p>For state that must match exactly (positions in a lockstep game, currencies, timers), store <b>integers in fixed units</b> (milli-studs, cents, ticks) and convert to floats only for display.</p>`,
  uses:[`<b>Lockstep and rollback simulations</b>.`,
        `<b>Economy values</b>: never store currency as fractional floats.`],
  gotchas:[`Luau numbers are doubles. Integers are exact only up to 2^53. That's plenty for milli-units, but watch multiplications.`,
           `Functions like <code>math.sin</code> may differ slightly across platforms. Deterministic simulations sometimes use lookup tables.`]
});

T({
  id:'dt-hash', title:'State hashing for desync detection', short:'compare a checksum, not the whole state', sig:'hash = (hash * 31 + value) % 2^32',
  ex:{code:`
local function Hash(units)
    local h = 17
    for _, u in units do
        h = (h * 31 + u.id) % 4294967296
        h = (h * 31 + u.x) % 4294967296
        h = (h * 31 + u.hp) % 4294967296
    end
    return h
end

local server = { { id = 1, x = 120, hp = 50 }, { id = 2, x = -40, hp = 80 } }
local client = { { id = 1, x = 120, hp = 50 }, { id = 2, x = -40, hp = 80 } }
print(Hash(server) == Hash(client))

client[2].hp = 79
print(Hash(server) == Hash(client))`,
  steps:[
    ['local server', 'Two copies of the simulation, one on each machine.'],
    ['print(Hash(server) == Hash(client))', 'Each side reduces its whole state to one number. Sending a single number per tick is cheap.', null, 'true'],
    ['client[2].hp = 79', 'A one-point difference creeps in on the client…'],
    ['print(Hash(server) == Hash(client))', '…and the hashes no longer match. A desync is detected on the very tick it happened.', null, 'false'],
  ]},
  body:`<p>Deterministic systems need a way to notice when two machines disagree. Comparing full states is too expensive to send every tick. Comparing a <b>hash</b> (a checksum folded from every relevant value in a fixed order) is cheap.</p>
<p>When hashes differ, log both states from that tick. The first differing field usually points straight at the non-deterministic code.</p>`,
  uses:[`<b>Lockstep RTS</b> and turn-based games.`,
        `<b>Testing</b>: run a replay twice and compare hashes.`],
  gotchas:[`Hash in a fixed order (arrays, not dictionary loops), and only integer or quantised values.`,
           `A matching hash is strong evidence of matching state, not proof, but it's good enough for detection.`]
});

T({
  id:'dt-replay', title:'Replays from inputs', short:'record inputs, not positions', sig:'replay = { seed, inputs[tick] }',
  ex:{code:`
local function Simulate(seed, inputs, ticks)
    local rng = Random.new(seed)
    local x, score = 0, 0
    for tick = 1, ticks do
        local input = inputs[tick] or 0
        x += input
        if rng:NextInteger(1, 4) == 1 then score += x end
    end
    return x, score
end

local recorded = { seed = 99, inputs = { [1] = 1, [2] = 1, [5] = -1 } }
local liveX, liveScore = Simulate(recorded.seed, recorded.inputs, 10)
local replayX, replayScore = Simulate(recorded.seed, recorded.inputs, 10)
print(liveX == replayX, liveScore == replayScore)`,
  steps:[
    ['local recorded', 'A replay is just the <b>seed</b> plus the <b>inputs</b> that changed, per tick. That\'s tiny compared with recording every position.', {recorded:'{ seed = 99, inputs = { [1]=1, [2]=1, [5]=-1 } }'}],
    ['local liveX, liveScore', 'Play the game live…'],
    ['local replayX, replayScore', '…and later, feed the same seed and inputs through the same simulation.'],
    ['print(liveX == replayX', 'Determinism guarantees the identical result, so the replay is perfect.', null, 'true true'],
  ]},
  body:`<p>If the simulation is deterministic (fixed timestep, seeded random, stable order, exact numbers), then the <b>inputs alone</b> fully describe a match. Record the seed and each tick's inputs, and you can replay, rewind, share or verify any game.</p>
<p>This is also how many anti-cheat systems verify speedruns and high scores: re-simulate the submitted inputs on the server.</p>`,
  uses:[`<b>Replays and killcams</b>, ghost races, bug reproduction, score verification.`],
  gotchas:[`Any non-determinism (a <code>math.random</code>, a dictionary loop, a frame-rate-dependent value) breaks replays. Hash every N ticks to catch it.`,
           `Replays break when game rules change. Store the game version with each replay.`]
});

T({
  id:'dt-lockstep', title:'Lockstep networking', short:'everyone simulates, only inputs travel', sig:'wait for all inputs for tick N, then Step(N)',
  ex:{code:`
local inbox = { [1] = { A = "move" }, [2] = { A = "attack", B = "move" } }
local PLAYERS = { "A", "B" }

local function TryStep(tick)
    local inputs = inbox[tick] or {}
    for _, p in PLAYERS do
        if inputs[p] == nil then
            return false, "waiting for " .. p .. " at tick " .. tick
        end
    end
    return true, "step " .. tick
end

print(TryStep(1))
inbox[1].B = "idle"
print(TryStep(1))
print(TryStep(2))`,
  steps:[
    ['local inbox', 'Inputs received so far, per tick and per player.', {inbox:'{ [1] = { A }, [2] = { A, B } }'}],
    ['print(TryStep(1))', 'Tick 1 can\'t run yet: B\'s input hasn\'t arrived. Every machine waits.', null, 'false waiting for B at tick 1'],
    ['inbox[1].B = "idle"', 'B\'s input arrives.', {inbox:'{ [1] = { A, B }, [2] = { A, B } }'}],
    ['print(TryStep(1))', 'Now everyone has the same inputs, so everyone runs the same step.', null, 'true step 1'],
    ['print(TryStep(2))', '', null, 'true step 2'],
  ]},
  body:`<p>In <b>lockstep</b>, every machine runs the full deterministic simulation, and only <b>inputs</b> are sent over the network. A tick runs only when every player's input for it has arrived. Bandwidth stays tiny however many units exist, which is why RTS games with thousands of units use it.</p>
<p>The cost: everyone waits for the slowest connection. Adding a small input delay (inputs apply a few ticks later) hides most of that.</p>`,
  uses:[`<b>RTS and tactics games</b> with many units.`,
        `<b>Turn-based games</b>, where it's natural.`],
  gotchas:[`One non-deterministic line and the machines silently diverge. Hash state every few ticks.`,
           `Roblox's default model is server-authoritative with replication. Lockstep is a custom design for special cases.`]
});

T({
  id:'dt-rollback', title:'Rollback and resimulation', short:'predict, then correct by replaying', sig:'save snapshot → late input arrives → restore → resimulate to now',
  ex:{code:`
local function Step(state, input)
    return { x = state.x + (input == "right" and 1 or input == "left" and -1 or 0) }
end

local snapshots = { [0] = { x = 0 } }
local inputs = { "right", "right", "right" }   -- remote input for ticks 1-3, predicted
for tick = 1, 3 do snapshots[tick] = Step(snapshots[tick - 1], inputs[tick]) end
print("predicted x at tick 3:", snapshots[3].x)

inputs[2] = "left"                              -- the real input for tick 2 arrives late
for tick = 2, 3 do snapshots[tick] = Step(snapshots[tick - 1], inputs[tick]) end
print("corrected x at tick 3:", snapshots[3].x)`,
  steps:[
    ['local snapshots', 'Keep a snapshot of the state for each recent tick.', {snapshots:'{ [0] = { x = 0 } }'}],
    ['local inputs', 'The other player\'s inputs haven\'t arrived, so <b>predict</b> them: assume they keep doing what they did last.', {inputs:'{ right, right, right }'}],
    ['print("predicted', 'Simulate ahead with no waiting. The game feels instant.', {snapshots:'{ 0, 1, 2, 3 }'}, 'predicted x at tick 3: 3'],
    ['inputs[2] = "left"', 'The real tick-2 input arrives, and the prediction was wrong.', {inputs:'{ right, left, right }'}],
    ['for tick = 2, 3 do', '<b>Roll back</b> to tick 1\'s snapshot and <b>resimulate</b> ticks 2 and 3 with the corrected input.', {snapshots:'{ 0, 1, 0, 1 }'}],
    ['print("corrected', 'Within one frame the state is right again.', null, 'corrected x at tick 3: 1'],
  ]},
  body:`<p><b>Rollback netcode</b> never waits. It predicts missing inputs, simulates ahead, and when the real input arrives and differs, it restores the snapshot from just before it and re-runs the simulation up to the present. Fighting games use it because it hides latency without input delay.</p>
<p>It needs everything on this page: a deterministic, fixed-step simulation, cheap snapshots (immutable state makes those free) and fast resimulation.</p>`,
  uses:[`<b>Fighting and fast competitive games</b>.`,
        `<b>Client-side prediction</b> of the local character, corrected by the server (the same idea, one player).`],
  gotchas:[`Resimulating many ticks every frame is expensive. Keep the step function fast and the rollback window small.`,
           `Visual effects triggered during a mispredicted tick must be corrected or cancelled too.`]
});
})();
