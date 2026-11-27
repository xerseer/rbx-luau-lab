(function(){
"use strict";
const T = Lab.subject({
  id:'perf', title:'Performance & memory', glyph:'perf',
  blurb:'Making Luau fast where it matters: measuring first, allocation, table sizing, reuse, loops, lookups, native code generation and memory.'
});

T({
  id:'pf-measure', title:'Measure before you optimise', short:'os.clock() benchmarks', sig:'local t0 = os.clock(); ...; print(os.clock() - t0)',
  ex:{code:`
local function Bench(label, runs, fn)
    fn() -- warm up
    local start = os.clock()
    for _ = 1, runs do fn() end
    local perCall = (os.clock() - start) / runs
    print(string.format("%-10s %.3f µs", label, perCall * 1e6))
end

local list = table.create(1000, 1)

Bench("ipairs", 2000, function()
    local s = 0 for _, v in ipairs(list) do s += v end
end)
Bench("numeric", 2000, function()
    local s = 0 for i = 1, #list do s += list[i] end
end)`,
  steps:[
    [1, 'A tiny benchmark helper: warm up once, run many times, report the average per call.'],
    [9, '1000 ones to sum.', {list:'{ 1, 1, 1, … ×1000 }'}],
    [11, 'Time one way of looping…', null, 'ipairs     ~3 µs'],
    [14, '…against another. Your numbers will differ by machine; compare them on <b>yours</b>.', null, 'numeric    ~2.5 µs'],
  ]},
  body:`<p>Guessing about performance is usually wrong. Before changing code for speed:</p>
<ol><li><b>Find the hot spot</b> with the MicroProfiler (Ctrl+F6) or the Script Performance window.</li>
<li><b>Benchmark</b> the alternatives in isolation with <code>os.clock()</code>, many runs, after a warm-up.</li>
<li><b>Change one thing</b> and measure again.</li></ol>
<p>A 10× win almost always comes from doing less work (a better algorithm, caching, fewer calls per frame), not from micro-tricks.</p>`,
  uses:[`<b>Per-frame systems</b>: AI, projectiles, custom physics.`,
        `<b>Choosing between approaches</b> with numbers, not opinions.`],
  gotchas:[`The numbers in the console here are illustrative. Run it in Studio to see real timings.`,
           `Benchmarks in Studio differ from live servers and phones. Test on the slowest device you support.`,
           `<code>os.clock()</code> measures CPU time on the server. Use <code>debug.profilebegin/profileend</code> to label regions in the MicroProfiler.`]
});

T({
  id:'pf-alloc', title:'Allocation in hot loops', short:'reuse tables, avoid per-frame garbage', sig:'hoist tables and closures out of the loop',
  ex:[{name:'allocating', code:`
local made = 0
local function Step(positions)
    for i, p in positions do
        local offset = { x = 1, y = 0 }   -- new table every item, every frame
        made += 1
        positions[i] = { x = p.x + offset.x, y = p.y + offset.y }
        made += 1
    end
end

local ps = { { x = 0, y = 0 }, { x = 5, y = 5 } }
for _ = 1, 60 do Step(ps) end
print(made, ps[1].x)`,
  steps:[
    [4, 'A temporary table per item…'],
    [6, '…and a new result table per item.'],
    [12, 'One second at 60 FPS with only 2 items makes 240 tables of garbage. With 500 enemies it\'s 60,000 per second.', {made:'240'}],
    [13, '', null, '240 60'],
  ]},
  {name:'reusing', code:`
local OFFSET_X, OFFSET_Y = 1, 0
local function Step(positions)
    for _, p in positions do
        p.x += OFFSET_X
        p.y += OFFSET_Y
    end
end

local ps = { { x = 0, y = 0 }, { x = 5, y = 5 } }
for _ = 1, 60 do Step(ps) end
print(ps[1].x)`,
  steps:[
    [1, 'Constants are hoisted out of the loop.'],
    [4, 'Update the existing tables in place. There are zero allocations per frame.'],
    [11, '', null, '60'],
  ]}],
  body:`<p>Every <code>{}</code>, closure and string concatenation allocates memory, which the garbage collector must later clean up. In code that runs every frame for many objects, that adds up to CPU time spent collecting, and sometimes visible hitches.</p>
<p>In hot paths: update tables in place, hoist constant tables and closures out of loops, and reuse scratch tables with <code>table.clear</code>. Roblox's <code>Vector3</code> and <code>CFrame</code> are value types, so making them is cheap and isn't a concern here.</p>`,
  uses:[`<b>Projectile and particle systems</b>, custom character controllers, AI loops.`],
  gotchas:[`Mutating in place makes code less pure. Only do it where the profiler says it matters.`,
           `A closure created inside a loop is a new allocation each time, even when it captures nothing that changes.`]
});

T({
  id:'pf-create', title:'Sizing tables up front', short:'table.create(n, value)', sig:'table.create(count, fill?) · table.clear(t)',
  ex:{code:`
local N = 5
local grid = table.create(N, 0)
print(#grid, grid[3])

local scratch = {}
for frame = 1, 3 do
    table.clear(scratch)
    for i = 1, frame do scratch[i] = i * 10 end
    print(frame, #scratch)
end`,
  steps:[
    [2, '<code>table.create</code> allocates the array part at the right size once, and can fill it.', {grid:'{ 0, 0, 0, 0, 0 }'}],
    [3, '', null, '5 0'],
    [5, 'A scratch table reused every frame.', {scratch:'{ }'}],
    [7, '<code>table.clear</code> empties it but <b>keeps its memory</b>, so refilling doesn\'t reallocate.', {frame:'1', scratch:'{ 10 }'}, '1 1'],
    [9, '', {frame:'2', scratch:'{ 10, 20 }'}, '2 2'],
    [9, '', {frame:'3', scratch:'{ 10, 20, 30 }'}, '3 3'],
  ]},
  body:`<p>A table that grows one element at a time is resized several times on the way (it doubles each time it runs out). If you know the final size, <code>table.create(n)</code> allocates it in one go.</p>
<p><code>table.clear(t)</code> removes every key but keeps the allocated space, which is ideal for scratch tables reused every frame.</p>`,
  uses:[`<b>Grids, buffers of samples, preallocated pools</b>.`,
        `<b>Per-frame result lists</b> ("enemies in range this frame").`],
  gotchas:[`<code>table.create(n, {})</code> puts the <b>same</b> table in every slot. Fill with a loop if each slot needs its own table.`,
           `Clearing a table others still hold a reference to empties it for them too.`]
});

T({
  id:'pf-loops', title:'Loops and lookups', short:'for i = 1, n · generalized for · locals', sig:'local list = self.items  -- hoist repeated field reads',
  ex:{code:`
local enemies = { { hp = 10 }, { hp = 0 }, { hp = 4 } }
local world = { enemies = enemies, gravity = 196.2 }

local alive = 0
local list = world.enemies       -- one lookup instead of one per iteration
for i = 1, #list do
    if list[i].hp > 0 then alive += 1 end
end

for _, enemy in list do          -- generalized iteration: fast and tidy
    enemy.hp = math.max(0, enemy.hp - 1)
end
print(alive, list[1].hp, list[3].hp)`,
  steps:[
    [5, 'Read a nested field <b>once</b> into a local, instead of <code>world.enemies[i]</code> every iteration.', {list:'world.enemies'}],
    [6, 'A numeric <code>for</code> over an array.', {alive:'2'}],
    [10, 'Generalized iteration (<code>for k, v in t</code>) is just as fast as <code>ipairs</code>/<code>pairs</code> in Luau and reads better.', {list:'{ {hp=9}, {hp=0}, {hp=3} }'}],
    [13, '', null, '2 9 3'],
  ]},
  body:`<p>Luau's compiler and VM already make many old Lua tricks unnecessary. Global built-ins like <code>math.max</code> are resolved at load time and called through fast paths, so <code>local max = math.max</code> buys little today.</p>
<p>What still helps: hoisting <b>repeated table field reads</b> out of loops, avoiding <b>method calls</b> on Instances in hot loops (cache <code>part.Position</code> in a local), and not calling the <b>same expensive function</b> twice.</p>`,
  uses:[`<b>Any per-frame loop</b> over many objects.`],
  gotchas:[`Reading properties of Roblox Instances is far slower than reading table fields. Mirror hot values into a plain table.`,
           `Readable code first. Apply these only to loops the profiler points at.`]
});

T({
  id:'pf-strings', title:'Strings: interning and building', short:'strings are immutable values', sig:'table.concat(parts) · buffer for bytes',
  ex:{code:`
local start = os.clock()
local s = ""
for i = 1, 2000 do s ..= "x" end
local slow = os.clock() - start

start = os.clock()
local parts = table.create(2000)
for i = 1, 2000 do parts[i] = "x" end
local joined = table.concat(parts)
local fast = os.clock() - start

print(#s == #joined, slow > fast)`,
  steps:[
    [3, 'Each <code>..=</code> builds a <b>brand new string</b> and copies everything so far. 2000 steps copy about 2 million characters in total.', {s:'"xxxx…" (2000)'}],
    [8, 'Collect pieces in a table…', {parts:'{ "x", "x", … ×2000 }'}],
    [9, '…and join once at the end: one copy.', {joined:'"xxxx…" (2000)'}],
    [12, 'Same result; the second way does far less work. (Timing is usually, not always, in its favour at this tiny size.)', null, 'true true'],
  ]},
  body:`<p>Luau strings are <b>immutable</b> and <b>interned</b>: equal strings share memory, so comparing two strings is just a pointer check. But every change makes a new string. Appending in a loop is quadratic: the total work grows with the square of the length.</p>
<p>Use <code>table.concat</code> to build text, and the <code>buffer</code> library to build binary data (see Buffers).</p>`,
  uses:[`<b>Serialising</b> data, building long logs, generating UI rich text.`],
  gotchas:[`Short, one-off concatenations are fine. This matters for loops over hundreds of pieces.`,
           `Using strings as table keys is fast thanks to interning, so don't avoid them for speed.`]
});

T({
  id:'pf-native', title:'Native code generation', short:'--!native · @native', sig:'--!native at the top, or @native before a function',
  ex:{code:`
--!optimize 2

@native
local function SumSquares(n: number): number
    local total = 0
    for i = 1, n do
        total += i * i
    end
    return total
end

print(SumSquares(1000))`,
  steps:[
    [1, '<code>--!optimize 2</code> enables the strongest compiler optimisations (Roblox already uses it for live games).'],
    [3, '<code>@native</code> asks Roblox to compile this function to <b>machine code</b> on the server instead of interpreting bytecode.'],
    [4, 'Type annotations help native code. A function that knows <code>n</code> is a number can skip type checks.'],
    [12, '', null, '333833500'],
  ]},
  body:`<p>Roblox servers can compile Luau to native machine code. Mark a whole script with <code>--!native</code> or single functions with <code>@native</code>. Number-heavy loops (maths, buffers, simulation, noise) can run several times faster.</p>
<p>It helps most for code that does lots of arithmetic on numbers, vectors and buffers, and least for code that mostly calls Roblox APIs or builds tables.</p>`,
  uses:[`<b>Procedural generation</b>, pathfinding, custom physics, compression, serialisation.`],
  gotchas:[`Native code uses more memory, and there's a per-place budget. Mark the hot functions, not everything.`,
           `Benchmark before and after. Some code doesn't get faster.`,
           `Availability of native code generation on clients varies. Check Roblox's current documentation.`]
});

T({
  id:'pf-memory', title:'Watching memory', short:'gcinfo() · leaks · weak tables', sig:'gcinfo() -> kilobytes in use',
  ex:{code:`
local before = gcinfo()

local hoard = {}
for i = 1, 20000 do hoard[i] = { id = i, name = "item" .. i } end
local during = gcinfo()

hoard = nil
print(during > before)
-- after a garbage collection runs, gcinfo() drops back near "before"`,
  steps:[
    [1, '<code>gcinfo()</code> returns how many kilobytes Luau is using right now.', {before:'~ 1,200 KB'}],
    [4, '20,000 small tables.', {hoard:'{ … ×20000 }'}],
    [5, '', {during:'~ 3,400 KB'}],
    [7, 'Dropping the only reference makes it all garbage…', {hoard:'nil'}],
    [8, '', null, 'true'],
    [9, '…and the next collection gets it back. If memory <b>never</b> goes back down after objects are gone, something still references them. That\'s a leak.'],
  ]},
  body:`<p>Luau frees memory automatically once nothing references it. Leaks happen when something long-lived <b>still</b> references things you're done with: a connection, a module cache, a global list, a closure.</p>
<p>To find leaks, watch memory over time (the Developer Console's Memory tab, or <code>gcinfo()</code>), repeat an action (spawn and despawn 100 enemies), and check whether usage returns to where it started.</p>`,
  uses:[`<b>Long-running servers</b>: a slow leak crashes them after hours.`,
        `<b>Mobile clients</b> with tight memory limits.`],
  gotchas:[`Memory rising briefly is normal. The collector runs in steps. Look at the trend over minutes.`,
           `Instance memory (parts, textures) is tracked separately from Luau's heap.`]
});

T({
  id:'pf-budget', title:'Spreading work across frames', short:'time-sliced loops', sig:'if os.clock() - start > BUDGET then task.wait() end',
  ex:{code:`
local BUDGET = 0.002 -- 2 ms per frame
local items = table.create(10, 0)
local processed, frames = 0, 1

local frameStart = os.clock()
for i = 1, #items do
    items[i] = i * i               -- the "expensive" work
    processed += 1
    if i % 4 == 0 then             -- pretend the budget ran out every 4 items
        frames += 1
        -- task.wait()
        frameStart = os.clock()
    end
end
print(processed, frames)`,
  steps:[
    [1, 'Decide how much time per frame this job may use.', {BUDGET:'0.002'}],
    [7, 'Do one unit of work.', {processed:'1'}],
    [9, 'After each unit, check the clock. When the budget is spent, <code>task.wait()</code> yields until the next frame. (Simulated here as every 4 items.)', {processed:'4', frames:'2'}],
    [9, '', {processed:'8', frames:'3'}],
    [15, '10 items done across 3 frames, with no single frame stalled.', {processed:'10'}, '10 3'],
  ]},
  body:`<p>Some jobs are simply big: generating a map, rebuilding a navigation grid, loading hundreds of items. Done in one go, they freeze the game for that frame. <b>Time slicing</b> does a little each frame until it's finished.</p>
<p>Check <code>os.clock()</code> against a budget (1–4 ms is typical), and yield with <code>task.wait()</code> when it's spent. Coroutines make this natural: the job reads as one loop.</p>`,
  uses:[`<b>Procedural generation</b>, chunk loading, bulk DataStore processing, large UI lists.`],
  gotchas:[`The world can change between slices. Re-check anything you rely on after each yield.`,
           `Make sure two slicing jobs can't start on the same data at once.`]
});
})();
