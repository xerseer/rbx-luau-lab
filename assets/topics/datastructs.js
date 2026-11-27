(function(){
"use strict";
const T = Lab.subject({
  id:'ds', title:'Data structures', glyph:'data',
  blurb:'The right container for the job: queues, ring buffers, linked lists, heaps, sets, LRU caches, tries and sparse sets, all built from tables.'
});

T({
  id:'ds-queue', title:'Queues that stay fast', short:'head and tail indexes', sig:'q.items[q.tail] = v; q.tail += 1   ·   v = q.items[q.head]; q.head += 1',
  ex:{code:`
local Queue = {}
Queue.__index = Queue
function Queue.new() return setmetatable({ items = {}, head = 1, tail = 1 }, Queue) end
function Queue:Push(v) self.items[self.tail] = v; self.tail += 1 end
function Queue:Pop()
    if self.head == self.tail then return nil end
    local v = self.items[self.head]
    self.items[self.head] = nil
    self.head += 1
    return v
end
function Queue:Size() return self.tail - self.head end

local q = Queue.new()
q:Push("Ana") q:Push("Bo") q:Push("Cyd")
print(q:Pop(), q:Pop(), q:Size())`,
  steps:[
    [14, 'Two counters mark the front (<code>head</code>) and the next free slot (<code>tail</code>).', {q:'{ items = { }, head = 1, tail = 1 }'}],
    [15, 'Push writes at <code>tail</code> and moves it on.', {q:'{ items = { [1] Ana, [2] Bo, [3] Cyd }, head = 1, tail = 4 }'}],
    [16, 'Pop reads at <code>head</code>, clears the slot and moves head on. Nothing else in the table moves.', {q:'{ items = { [3] Cyd }, head = 3, tail = 4 }'}, 'Ana Bo 1'],
  ]},
  body:`<p>The obvious queue, <code>table.insert(t, v)</code> to add and <code>table.remove(t, 1)</code> to take the front, is <b>slow</b>: removing index 1 shifts every other element down. With 10,000 items, every pop moves 10,000 values.</p>
<p>Two indexes fix it. Push and pop are both constant time, whatever the size.</p>`,
  uses:[`<b>Matchmaking queues</b>, spawn queues, chat message queues.`,
        `<b>Breadth-first search</b> (pathfinding, flood fill).`,
        `<b>Job queues</b> processed a few per frame.`],
  gotchas:[`The indexes keep growing, which is harmless in practice (numbers are exact up to 2^53). Reset them to 1 when the queue empties if you like.`,
           `<code>#q.items</code> is meaningless here because the table has holes. Use <code>Size()</code>.`]
});

T({
  id:'ds-ring', title:'Ring buffers', short:'fixed size, oldest gets overwritten', sig:'index = (count % SIZE) + 1',
  ex:{code:`
local SIZE = 3
local ring = { data = table.create(SIZE, 0), count = 0 }

local function Add(value)
    ring.data[(ring.count % SIZE) + 1] = value
    ring.count += 1
end

local function Average()
    local n = math.min(ring.count, SIZE)
    local sum = 0
    for i = 1, n do sum += ring.data[i] end
    return sum / n
end

for _, ping in { 80, 120, 100, 40 } do Add(ping) end
print(ring.data[1], ring.data[2], ring.data[3], Average())`,
  steps:[
    [2, 'A fixed block of 3 slots.', {ring:'{ data = { 0, 0, 0 }, count = 0 }'}],
    [16, 'Samples go into slots 1, 2, 3…', {ring:'{ data = { 80, 120, 100 }, count = 3 }'}],
    [5, '…and the 4th wraps round: <code>(3 % 3) + 1 = 1</code> overwrites the oldest.', {ring:'{ data = { 40, 120, 100 }, count = 4 }'}],
    [17, 'The average covers only the last 3 samples.', null, '40 120 100 86.66666666666667'],
  ]},
  body:`<p>A <b>ring buffer</b> is a fixed-size array where writing past the end wraps to the start and overwrites the oldest value. Memory never grows, and there's no shifting.</p>
<p>It's the natural container for "the last N things": recent samples, recent inputs, recent positions.</p>`,
  uses:[`<b>Ping and FPS smoothing</b> over the last N frames.`,
        `<b>Position history</b> for lag compensation and rewind.`,
        `<b>Combat logs and chat history</b> with a fixed length.`],
  gotchas:[`Slot 1 isn't always the oldest. To read in age order, start at <code>(count % SIZE) + 1</code> and wrap.`]
});

T({
  id:'ds-linked', title:'Linked lists', short:'nodes pointing to nodes', sig:'node = { value = v, next = node }',
  ex:{code:`
local list = { head = nil }

local function PushFront(value)
    list.head = { value = value, next = list.head }
end

local function Remove(value)
    local prev, node = nil, list.head
    while node do
        if node.value == value then
            if prev then prev.next = node.next else list.head = node.next end
            return true
        end
        prev, node = node, node.next
    end
    return false
end

PushFront("C") PushFront("B") PushFront("A")
Remove("B")
local node, out = list.head, {}
while node do table.insert(out, node.value) node = node.next end
print(table.concat(out, " -> "))`,
  steps:[
    [19, 'Each push makes a node whose <code>next</code> is the old head.', {list:'A → B → C'}],
    [20, 'To remove B, walk until you find it…', {prev:'A', node:'B'}],
    [11, '…then point A\'s <code>next</code> past it. Nothing else moves.', {list:'A → C'}],
    [23, '', {prev:null, node:null}, 'A -> C'],
  ]},
  body:`<p>A <b>linked list</b> is a chain of small tables, each pointing at the next. Inserting or removing a node you already hold is constant time. There's no shifting like with arrays.</p>
<p>In Luau, plain arrays are usually faster for most jobs thanks to cache-friendly storage and the fast <code>table</code> library. Linked lists pay off when you remove from the <b>middle</b> often and already hold the node (for example, the order list in an LRU cache).</p>`,
  uses:[`<b>LRU caches</b> (doubly linked).`,
        `<b>Intrusive lists</b> of active objects that remove themselves.`,
        `<b>Undo chains</b> and persistent stacks that share tails.`],
  gotchas:[`Finding a value is still a walk from the start. A linked list doesn't speed up searching.`,
           `Each node is its own table, so it costs more memory than an array slot.`]
});

T({
  id:'ds-heap', title:'Binary heaps (priority queues)', short:'always pop the smallest, fast', sig:'parent = i // 2 · children = 2i, 2i + 1',
  ex:{code:`
local heap = {}

local function Push(v)
    table.insert(heap, v)
    local i = #heap
    while i > 1 and heap[i // 2] > heap[i] do
        heap[i // 2], heap[i] = heap[i], heap[i // 2]
        i //= 2
    end
end

local function Pop()
    local top = heap[1]
    heap[1] = heap[#heap]
    heap[#heap] = nil
    local i = 1
    while true do
        local l, r, smallest = i * 2, i * 2 + 1, i
        if heap[l] and heap[l] < heap[smallest] then smallest = l end
        if heap[r] and heap[r] < heap[smallest] then smallest = r end
        if smallest == i then break end
        heap[i], heap[smallest] = heap[smallest], heap[i]
        i = smallest
    end
    return top
end

for _, t in { 5, 1, 8, 3 } do Push(t) end
print(Pop(), Pop(), Pop(), Pop())`,
  steps:[
    [28, 'Push 5, then 1. 1 is smaller than its parent 5, so it bubbles up to the top.', {heap:'{ 1, 5 }'}],
    [7, 'Push 8: its parent 1 is smaller, so it stays put. Push 3: it swaps with its parent 5.', {heap:'{ 1, 3, 8, 5 }'}],
    [13, 'Pop takes the top (1, the smallest), moves the last item up, and sinks it down to its place.', {heap:'{ 3, 5, 8 }'}],
    [29, 'Each pop returns the next smallest.', {heap:'{ }'}, '1 3 5 8'],
  ]},
  body:`<p>A <b>binary heap</b> keeps the smallest item at index 1 without sorting everything. It's a tree stored in an array: the parent of <code>i</code> is <code>i // 2</code>, and its children are <code>2i</code> and <code>2i + 1</code>. Push and pop each take about log₂(n) swaps, about 14 for 10,000 items.</p>
<p>Use it whenever you repeatedly need "the most urgent thing next".</p>`,
  uses:[`<b>A* and Dijkstra</b> pathfinding open sets.`,
        `<b>Timers and scheduled events</b>: always the soonest next.`,
        `<b>AI decisions</b> by priority.`],
  gotchas:[`Store <code>{ priority, item }</code> pairs and compare <code>.priority</code> for real use.`,
           `A heap isn't sorted beyond the top. Don't loop over it expecting order.`]
});

T({
  id:'ds-set', title:'Sets', short:'{ [value] = true }', sig:'set[v] = true · if set[v] then · set[v] = nil',
  ex:{code:`
local function Set(list) local s = {} for _, v in list do s[v] = true end return s end
local function Union(a, b) local s = table.clone(a) for v in b do s[v] = true end return s end
local function Intersect(a, b) local s = {} for v in a do if b[v] then s[v] = true end end return s end
local function Size(s) local n = 0 for _ in s do n += 1 end return n end

local redTeam = Set({ "Ana", "Bo", "Cyd" })
local inZone = Set({ "Bo", "Cyd", "Dee" })

print(redTeam.Bo, redTeam.Dee)
print(Size(Union(redTeam, inZone)), Size(Intersect(redTeam, inZone)))`,
  steps:[
    [6, 'A set is a table whose <b>keys</b> are the members.', {redTeam:'{ Ana, Bo, Cyd }'}],
    [7, '', {inZone:'{ Bo, Cyd, Dee }'}],
    [9, 'Membership is one table lookup, whatever the size. An array would need a loop.', null, 'true nil'],
    [10, 'Union: everyone in either (4). Intersection: red players in the zone (Bo and Cyd).', null, '4 2'],
  ]},
  body:`<p>When you only care <b>whether</b> something is in a collection, use its value as a key: <code>set[v] = true</code>. Adding, removing and checking are all one table operation, compared with <code>table.find</code>, which scans the whole array.</p>`,
  uses:[`<b>Players in a zone</b>, tagged parts, visited cells.`,
        `<b>Unlocked items</b> and achievements.`,
        `<b>De-duplicating</b> a list.`],
  gotchas:[`Sets have no order and no <code>#</code>. Count with a loop or keep a size counter.`,
           `Instance keys keep Instances alive. Remove them when the Instance is destroyed (or use a weak-keyed set).`]
});

T({
  id:'ds-lru', title:'LRU caches', short:'keep the N most recently used', sig:'Get moves to front · Put evicts the back when full',
  ex:{code:`
local CAPACITY = 2
local cache, order = {}, {}

local function Touch(key)
    local i = table.find(order, key)
    if i then table.remove(order, i) end
    table.insert(order, 1, key)
end

local function Put(key, value)
    cache[key] = value
    Touch(key)
    if #order > CAPACITY then
        local old = table.remove(order)
        cache[old] = nil
        print("evicted " .. old)
    end
end

local function Get(key)
    if cache[key] ~= nil then Touch(key) end
    return cache[key]
end

Put("a", 1) Put("b", 2)
Get("a")
Put("c", 3)
print(Get("a"), Get("b"), Get("c"))`,
  steps:[
    [25, 'Two entries. The order list has the most recent first.', {cache:'{ a = 1, b = 2 }', order:'{ "b", "a" }'}],
    [26, 'Reading <code>a</code> makes it the most recent.', {order:'{ "a", "b" }'}],
    [27, 'Adding <code>c</code> goes over capacity, so the <b>least recently used</b> (b) is dropped.', {cache:'{ a = 1, c = 3 }', order:'{ "c", "a" }'}, 'evicted b'],
    [28, '', null, '1 nil 3'],
  ]},
  body:`<p>An <b>LRU</b> (least recently used) cache holds at most N entries. When it's full, it throws away whatever hasn't been touched for longest. Memory stays bounded and the hot entries stay cached.</p>
<p>This version keeps the order in an array for clarity. Production versions use a doubly linked list plus a key→node map, so every operation is constant time.</p>`,
  uses:[`<b>Memoising</b> functions with unbounded inputs.`,
        `<b>Asset and data caches</b> on the client.`,
        `<b>Per-player caches</b> with a memory cap.`],
  gotchas:[`<code>table.find</code> and <code>table.remove</code> on the order array are linear. That's fine for small capacities and slow for thousands.`]
});

T({
  id:'ds-trie', title:'Tries for prefixes', short:'autocomplete trees', sig:'node.children[char] · node.word = true',
  ex:{code:`
local root = { children = {} }

local function Insert(word)
    local node = root
    for ch in word:gmatch(".") do
        node.children[ch] = node.children[ch] or { children = {} }
        node = node.children[ch]
    end
    node.word = word
end

local function Complete(prefix, out)
    local node = root
    for ch in prefix:gmatch(".") do
        node = node.children[ch]
        if not node then return out end
    end
    local function collect(n)
        if n.word then table.insert(out, n.word) end
        for _, child in n.children do collect(child) end
    end
    collect(node)
    return out
end

for _, cmd in { "kick", "kill", "kit", "teleport" } do Insert(cmd) end
local found = Complete("ki", {})
table.sort(found)
print(table.concat(found, ", "))`,
  steps:[
    [26, 'Each word becomes a path of letters. Shared prefixes share nodes: <code>k → i</code> is stored once for three words.', {root:'k → i → {c→k, l→l, t}  ·  t → e → …'}],
    [14, 'To complete "ki", walk down k, i…'],
    [18, '…then collect every word below that node.'],
    [29, '', {found:'{ "kick", "kill", "kit" }'}, 'kick, kill, kit'],
  ]},
  body:`<p>A <b>trie</b> stores strings as paths in a tree, one character per level. Looking up everything that starts with a prefix means walking the prefix (a few steps), then listing the subtree. You never scan the full word list.</p>`,
  uses:[`<b>Admin and chat command autocomplete</b>.`,
        `<b>Name filters</b> and searches over large item lists.`],
  gotchas:[`Each node is a table, so tries use more memory than a plain list. For a few hundred words, a filtered loop is fine.`,
           `<code>gmatch(".")</code> splits by byte. For non-English text, use <code>utf8.codes</code>.`]
});

T({
  id:'ds-sparse', title:'Sparse sets', short:'fast add, remove and dense iteration', sig:'dense = { ids } · sparse = { [id] = index }',
  ex:{code:`
local dense, sparse = {}, {}

local function Add(id)
    if sparse[id] then return end
    table.insert(dense, id)
    sparse[id] = #dense
end

local function Remove(id)
    local i = sparse[id]
    if not i then return end
    local last = dense[#dense]
    dense[i] = last
    sparse[last] = i
    dense[#dense] = nil
    sparse[id] = nil
end

Add(40) Add(7) Add(93)
Remove(40)
print(table.concat(dense, ","), sparse[93], sparse[40])`,
  steps:[
    [19, '<code>dense</code> is a packed array for fast loops. <code>sparse</code> maps each id to its position.', {dense:'{ 40, 7, 93 }', sparse:'{ [40] = 1, [7] = 2, [93] = 3 }'}],
    [20, 'To remove 40, move the <b>last</b> element (93) into its slot and fix 93\'s index. No shifting, no holes.', {dense:'{ 93, 7 }', sparse:'{ [93] = 1, [7] = 2 }'}],
    [21, '', null, '93,7 1 nil'],
  ]},
  body:`<p>A <b>sparse set</b> gives you three things at once: constant-time add, constant-time remove, and a tightly packed array to loop over. The trick is the <b>swap-remove</b>: fill the gap with the last element instead of shifting.</p>
<p>It's the core storage of most Entity Component Systems.</p>`,
  uses:[`<b>Active entity lists</b> that change every frame.`,
        `<b>ECS component storage</b> (see the ECS subject).`],
  gotchas:[`Order isn't preserved: removing reorders elements.`,
           `Don't remove from it while looping over it forwards. Loop backwards, or collect removals first.`]
});
})();
