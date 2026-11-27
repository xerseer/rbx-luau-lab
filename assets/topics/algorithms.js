(function(){
"use strict";
const T = Lab.subject({
  id:'algo', title:'Algorithms & complexity', glyph:'data', level:'Advanced',
  blurb:'Choosing work that scales: Big-O, binary search, custom sorting, fair shuffles, dependency ordering, dynamic programming, sliding windows and union-find.'
});

T({
  id:'al-bigo', title:'How work grows: Big-O', short:'O(1) · O(n) · O(n²) · O(log n)', sig:'count the steps as the input doubles',
  ex:{code:`
local function CountPairsSlow(n)
    local steps = 0
    for i = 1, n do
        for j = 1, n do steps += 1 end
    end
    return steps
end

local function CountLinear(n)
    local steps = 0
    for i = 1, n do steps += 1 end
    return steps
end

for _, n in { 10, 100, 1000 } do
    print(n, CountLinear(n), CountPairsSlow(n))
end`,
  steps:[
    [1, 'A loop inside a loop: every item meets every item.'],
    [9, 'One pass over the items.'],
    [16, 'n = 10: 10 steps against 100.', {n:'10'}, '10 10 100'],
    [16, 'n = 100: the linear one grows 10×, the nested one 100×.', {n:'100'}, '100 100 10000'],
    [16, 'n = 1000: a million steps. Every frame, with 1000 enemies, that\'s a frozen server.', {n:'1000'}, '1000 1000 1000000'],
  ]},
  body:`<p><b>Big-O</b> describes how the amount of work grows as the input grows, ignoring constant factors:</p>
<ul><li><b>O(1)</b>: the same however big (a table lookup).</li><li><b>O(log n)</b>: grows very slowly (binary search, heaps).</li><li><b>O(n)</b>: one pass.</li><li><b>O(n log n)</b>: a good sort.</li><li><b>O(n²)</b>: every pair. Fine for 50 items, deadly for 5,000.</li></ul>
<p>Picking a better complexity beats any micro-optimisation. "Every enemy checks every other enemy" is O(n²); a spatial grid makes it close to O(n).</p>`,
  uses:[`<b>Estimating</b> whether a system survives a 100-player server.`,
        `<b>Spotting</b> nested loops and <code>table.find</code> inside loops in code review.`],
  gotchas:[`<code>table.find</code>, <code>table.remove(t, 1)</code> and <code>table.insert(t, 1, v)</code> are O(n). Inside a loop, that's O(n²).`,
           `For small inputs the "worse" algorithm is often faster. Big-O is about growth.`]
});

T({
  id:'al-bsearch', title:'Binary search', short:'halve the range each step', sig:'while lo <= hi do mid = (lo + hi) // 2 ... end',
  ex:{code:`
local thresholds = { 0, 100, 250, 450, 700, 1000 }  -- XP needed for each level

local function LevelFor(xp)
    local lo, hi = 1, #thresholds
    while lo < hi do
        local mid = (lo + hi + 1) // 2
        if thresholds[mid] <= xp then lo = mid else hi = mid - 1 end
    end
    return lo
end

print(LevelFor(260), LevelFor(0), LevelFor(5000))`,
  steps:[
    [1, 'A <b>sorted</b> list of XP thresholds.', {thresholds:'{ 0, 100, 250, 450, 700, 1000 }'}],
    [12, 'Find the level for 260 XP. Search all six.', {lo:'1', hi:'6'}],
    [6, 'Middle is 4 (450). 450 > 260, so the answer is in the lower half.', {mid:'4', hi:'3'}],
    [6, 'Middle is 2 (100). 100 ≤ 260, so the answer is at 2 or above.', {mid:'2', lo:'2'}],
    [6, 'Middle is 3 (250). 250 ≤ 260, so lo = 3 = hi. Done in 3 steps.', {mid:'3', lo:'3'}],
    [12, '', {lo:null, hi:null, mid:null}, '3 1 6'],
  ]},
  body:`<p>In a <b>sorted</b> array, <b>binary search</b> checks the middle, throws away the half that can't contain the answer, and repeats. A million items take at most 20 steps.</p>
<p>The version on the left finds the <b>last</b> threshold that's ≤ xp. That shape ("which bracket is this value in?") comes up constantly: levels, rank tiers, loot tables built from cumulative weights.</p>`,
  uses:[`<b>Level from XP</b>, rank from rating.`,
        `<b>Weighted random</b> picks with a cumulative-weight array.`,
        `<b>Timeline lookups</b>: which keyframe is active at time t.`],
  gotchas:[`The array must be sorted, or the answers are silently wrong.`,
           `Off-by-one errors are the classic bug. Test the first item, the last item and values outside the range.`]
});

T({
  id:'al-sort', title:'Sorting by several keys', short:'table.sort with a comparator', sig:'table.sort(t, function(a, b) return a.x > b.x end)',
  ex:{code:`
local players = {
    { name = "Bo", wins = 5, time = 80 },
    { name = "Ana", wins = 7, time = 95 },
    { name = "Cyd", wins = 5, time = 62 },
}

table.sort(players, function(a, b)
    if a.wins ~= b.wins then return a.wins > b.wins end
    if a.time ~= b.time then return a.time < b.time end
    return a.name < b.name
end)

for rank, p in players do print(rank, p.name) end`,
  steps:[
    [1, '', {players:'{ Bo 5w/80s, Ana 7w/95s, Cyd 5w/62s }'}],
    [8, 'First key: more wins ranks higher.'],
    [9, 'On a tie, a faster time wins.'],
    [10, 'Final tie-break by name, so the order is always the same.'],
    [11, '', {players:'{ Ana 7w, Cyd 5w/62s, Bo 5w/80s }'}],
    [13, '', null, ['1 Ana', '2 Cyd', '3 Bo']],
  ]},
  body:`<p><code>table.sort(t, less)</code> sorts in place using your function, which must return true when <code>a</code> should come <b>before</b> <code>b</code>. For several keys, compare them in order and only fall through when they're equal.</p>
<p><code>table.sort</code> is <b>not stable</b>: equal items can end up in any order. A final unique tie-break (name, UserId) makes the result deterministic.</p>`,
  uses:[`<b>Leaderboards</b>, inventories sorted by rarity then name, turn order.`],
  gotchas:[`The comparator must be consistent: never <code>&lt;=</code>, and never true both ways. An invalid comparator can raise "invalid order function for sorting".`,
           `Sorting every frame is O(n log n) each frame. Keep the list sorted on insert if it changes rarely.`]
});

T({
  id:'al-shuffle', title:'Fair shuffles', short:'Fisher–Yates', sig:'for i = #t, 2, -1 do local j = rng:NextInteger(1, i); t[i], t[j] = t[j], t[i] end',
  ex:{code:`
local rng = Random.new(42)

local function Shuffle(list)
    for i = #list, 2, -1 do
        local j = rng:NextInteger(1, i)
        list[i], list[j] = list[j], list[i]
    end
    return list
end

local deck = { "A", "B", "C", "D", "E" }
Shuffle(deck)
print(#deck, table.concat(deck))`,
  steps:[
    [1, 'A seeded generator, so the shuffle can be repeated.', {rng:'Random(42)'}],
    [4, 'Walk from the end. Swap each slot with a random slot at or before it.', {i:'5'}],
    [5, 'Every item has exactly the same chance to land in each position.'],
    [13, 'Same five letters, new order. The exact order depends on the seed.', {i:null, deck:'{ shuffled }'}, '5 (e.g. DAECB)'],
  ]},
  body:`<p><b>Fisher–Yates</b> is the correct way to shuffle: one pass, each position filled by a uniformly random pick from what's left. The tempting shortcut <code>table.sort(t, function() return math.random() &lt; 0.5 end)</code> is <b>biased</b> and can error, so never use it.</p>
<p>Use a <code>Random</code> object with a seed when you need the same shuffle again (replays, daily challenges, server and client agreeing).</p>`,
  uses:[`<b>Card decks</b>, map rotations, spawn point order.`,
        `<b>Shuffle bags</b>: shuffle once, deal in order, reshuffle when empty.`],
  gotchas:[`Picking <code>j</code> from <code>1..#list</code> instead of <code>1..i</code> is a subtle bias bug.`]
});

T({
  id:'al-topo', title:'Dependency order (topological sort)', short:'start things after what they need', sig:'visit(node): visit each dependency first, then add node',
  ex:{code:`
local needs = {
    Combat = { "Data", "Effects" },
    Effects = { "Assets" },
    Data = {},
    Assets = {},
}

local order, state = {}, {}
local function Visit(name)
    if state[name] == "done" then return end
    assert(state[name] ~= "visiting", "cycle at " .. name)
    state[name] = "visiting"
    for _, dep in needs[name] do Visit(dep) end
    state[name] = "done"
    table.insert(order, name)
end

Visit("Combat")
print(table.concat(order, " -> "))`,
  steps:[
    [1, 'Each system lists what must start before it.', {needs:'Combat→Data,Effects · Effects→Assets'}],
    [18, 'Visit Combat. Before adding it, visit its dependencies.', {state:'{ Combat = visiting }'}],
    [13, 'Data has no dependencies, so it\'s added first.', {order:'{ Data }'}],
    [13, 'Effects needs Assets, so Assets goes in, then Effects.', {order:'{ Data, Assets, Effects }'}],
    [15, 'Finally Combat itself.', {order:'{ Data, Assets, Effects, Combat }', state:'{ all done }'}],
    [19, '', null, 'Data -> Assets -> Effects -> Combat'],
  ]},
  body:`<p>A <b>topological sort</b> orders items so everything comes after the things it depends on. A depth-first walk does it: visit dependencies, then add yourself. The "visiting" mark detects <b>cycles</b> (A needs B needs A), which have no valid order.</p>`,
  uses:[`<b>Service startup order</b> from declared dependencies.`,
        `<b>Quest and tech-tree unlocks</b>.`,
        `<b>Build steps</b>: crafting recipes that need other crafted parts.`],
  gotchas:[`Dependencies on names that don't exist crash here. Validate the graph first.`,
           `Several valid orders usually exist. If you need a stable one, visit names in sorted order.`]
});

T({
  id:'al-dp', title:'Dynamic programming', short:'build answers from smaller answers', sig:'best[n] = min over choices of best[n - choice] + 1',
  ex:{code:`
local coins = { 1, 5, 12 }

local function FewestCoins(amount)
    local best = { [0] = 0 }
    for a = 1, amount do
        best[a] = math.huge
        for _, c in coins do
            if c <= a and best[a - c] + 1 < best[a] then
                best[a] = best[a - c] + 1
            end
        end
    end
    return best[amount]
end

print(FewestCoins(15), FewestCoins(24))`,
  steps:[
    [1, 'Coin values. The greedy approach ("always take the biggest coin") fails for 15: 12+1+1+1 is 4 coins, but 5+5+5 is 3.', {coins:'{ 1, 5, 12 }'}],
    [4, 'Paying 0 needs 0 coins. That\'s the starting answer.', {best:'{ [0] = 0 }'}],
    [5, 'Work upwards: the best for each amount uses the best answers for smaller amounts.', {best:'{ 0, 1, 2, 3, 4, 1, 2, … }'}],
    [8, 'For 15: try ending with 1 (best[14] + 1), 5 (best[10] + 1 = 3) or 12 (best[3] + 1 = 4). Keep the smallest.', {'best[15]':'3'}],
    [16, '24 = 12 + 12.', null, '3 2'],
  ]},
  body:`<p><b>Dynamic programming</b> solves a big problem by solving every smaller version once, storing each answer, and building up. It turns exponential "try every combination" searches into simple loops.</p>
<p>The recipe: define what <code>best[x]</code> means, write how it follows from smaller x, fill a table from the bottom up.</p>`,
  uses:[`<b>Fewest items or steps</b>: change, crafting chains, upgrade paths.`,
        `<b>Knapsack</b>: best loot within a weight limit.`,
        `<b>Text diffs</b> and fuzzy name matching (edit distance).`],
  gotchas:[`Table size grows with the input. For large amounts, check memory, or keep only the rows you still need.`]
});

T({
  id:'al-window', title:'Sliding windows', short:'move a range along, update in O(1)', sig:'sum += new; sum -= old',
  ex:{code:`
local damage = { 5, 0, 12, 30, 2, 0, 0, 25 }  -- damage per second
local WINDOW = 3

local sum, worst, worstAt = 0, 0, 0
for i, d in damage do
    sum += d
    if i > WINDOW then sum -= damage[i - WINDOW] end
    if i >= WINDOW and sum > worst then worst, worstAt = sum, i end
end

print(worst, worstAt - WINDOW + 1, worstAt)`,
  steps:[
    [1, 'Damage taken each second. What\'s the worst 3-second burst?', {damage:'{ 5, 0, 12, 30, 2, 0, 0, 25 }'}],
    [6, 'Add the newest value…', {i:'4', sum:'47'}],
    [7, '…and drop the one that fell out of the window. Each step is O(1), whatever the window size.', {sum:'42'}],
    [8, 'Seconds 2–4 total 42, the worst burst so far.', {worst:'42', worstAt:'4'}],
    [11, '', {i:null}, '44 3 5'],
  ]},
  body:`<p>For "the best (or worst) run of k consecutive values", don't re-add k values at every position. Keep a running total: add the value entering the window and subtract the one leaving it. O(n) instead of O(n·k).</p>`,
  uses:[`<b>Anti-cheat</b>: too many actions in any 10-second window.`,
        `<b>Burst damage</b> and DPS meters.`,
        `<b>Moving averages</b> of ping or frame time.`],
  gotchas:[`Floating-point sums drift over very long runs. Recompute the total from scratch now and then.`]
});

T({
  id:'al-unionfind', title:'Union-find (connected groups)', short:'which things are connected?', sig:'Find(x) · Union(a, b)',
  ex:{code:`
local parent = {}
local function Find(x)
    if parent[x] == nil then parent[x] = x end
    if parent[x] ~= x then parent[x] = Find(parent[x]) end
    return parent[x]
end
local function Union(a, b) parent[Find(a)] = Find(b) end

-- Pipes connecting machines in a factory game
Union("pump", "tank")
Union("tank", "boiler")
Union("drill", "belt")

print(Find("pump") == Find("boiler"))
print(Find("pump") == Find("drill"))
Union("belt", "boiler")
print(Find("pump") == Find("drill"))`,
  steps:[
    [10, 'Each item starts in its own group. <code>Union</code> joins two groups by pointing one root at the other.', {parent:'pump→tank'}],
    [11, '', {parent:'pump→tank→boiler'}],
    [12, 'A separate network.', {parent:'pump→tank→boiler · drill→belt'}],
    [14, 'Same root, so they\'re connected. <code>Find</code> also flattens the path as it goes (path compression).', {parent:'pump→boiler, tank→boiler · drill→belt'}, 'true'],
    [15, '', null, 'false'],
    [16, 'One pipe joins the two networks.', {parent:'… belt→boiler'}],
    [17, '', null, 'true'],
  ]},
  body:`<p><b>Union-find</b> (disjoint sets) tracks which items belong to the same connected group, and merges groups almost instantly. Each group is a tree, and its root is the group's name. With path compression, <code>Find</code> is close to O(1).</p>
<p>It answers "is A connected to B?" without searching the whole network each time.</p>`,
  uses:[`<b>Power, pipe and conveyor networks</b> in building games.`,
        `<b>Territory</b> and connected regions on a grid.`,
        `<b>Generating mazes</b> (Kruskal's algorithm).`],
  gotchas:[`Union-find can join groups but can't split them. When pieces are removed, rebuild the groups.`]
});
})();
