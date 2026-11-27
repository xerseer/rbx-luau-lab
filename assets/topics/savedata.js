(function(){
"use strict";
const T = Lab.subject({
  id:'save', title:'Save data & migrations', glyph:'arch', level:'Advanced',
  blurb:'Player data that never gets lost or corrupted: schemas and defaults, versioned migrations, validation, dirty flags, compare-and-set updates, session locks and size budgets.'
});

T({
  id:'sv-defaults', title:'Schemas and reconciling defaults', short:'fill in what old saves are missing', sig:'Reconcile(saved, TEMPLATE)',
  ex:{code:`
local TEMPLATE = table.freeze({
    coins = 0,
    level = 1,
    settings = table.freeze({ music = true, sfx = true }),
})

local function Reconcile(data, template)
    for key, default in template do
        if data[key] == nil then
            data[key] = if type(default) == "table" then table.clone(default) else default
        elseif type(default) == "table" and type(data[key]) == "table" then
            Reconcile(data[key], default)
        end
    end
    return data
end

local old = { coins = 340, settings = { music = false } }
Reconcile(old, TEMPLATE)
print(old.coins, old.level, old.settings.music, old.settings.sfx)`,
  steps:[
    [1, 'The <b>template</b> is the current shape of player data, with a default for every field.'],
    [18, 'A save from before <code>level</code> and <code>sfx</code> existed.', {old:'{ coins = 340, settings = { music = false } }'}],
    [10, 'Missing fields get their default (tables are cloned so players don\'t share them).', {old:'{ coins = 340, level = 1, settings = { music = false } }'}],
    [12, 'Nested tables are reconciled recursively. Existing values are never overwritten.', {old:'{ coins = 340, level = 1, settings = { music = false, sfx = true } }'}],
    [20, '', null, '340 1 false true'],
  ]},
  body:`<p>Every time you add a field, every existing save lacks it. <b>Reconciling</b> against a template on load fills in defaults for anything missing, so the rest of your code can assume every field exists.</p>
<p>Keep the template frozen and in one module. It is your schema.</p>`,
  uses:[`<b>Every player data load.</b>`,
        `<b>Settings</b>, where new options appear over time.`],
  gotchas:[`Reconcile adds fields but doesn't rename or reshape them. That needs a migration (next topic).`,
           `Never put a shared table straight in from the template. Clone it, or every player edits the same one.`]
});

T({
  id:'sv-migrate', title:'Versioned migrations', short:'v1 → v2 → v3, one step at a time', sig:'while data.version < CURRENT do data = Migrations[data.version](data) end',
  ex:{code:`
local CURRENT = 3
local Migrations = {
    [1] = function(d) d.gold, d.cash = d.cash, nil d.version = 2 return d end,
    [2] = function(d)
        d.inventory = {}
        for _, id in d.items or {} do d.inventory[id] = (d.inventory[id] or 0) + 1 end
        d.items = nil
        d.version = 3
        return d
    end,
}

local function Migrate(data)
    data.version = data.version or 1
    while data.version < CURRENT do
        print("migrating from v" .. data.version)
        data = Migrations[data.version](data)
    end
    return data
end

local save = Migrate({ cash = 50, items = { "potion", "potion", "rope" } })
print(save.version, save.gold, save.inventory.potion, save.cash)`,
  steps:[
    [1, 'The schema version the code currently expects.', {CURRENT:'3'}],
    [22, 'A very old save with no version field: treat it as v1.', {data:'{ version = 1, cash = 50, items = { potion, potion, rope } }'}],
    [3, 'v1 → v2: <code>cash</code> was renamed to <code>gold</code>.', {data:'{ version = 2, gold = 50, items = {…} }'}, 'migrating from v1'],
    [5, 'v2 → v3: the item list became a count dictionary.', {data:'{ version = 3, gold = 50, inventory = { potion = 2, rope = 1 } }'}, 'migrating from v2'],
    [23, 'Any save, however old, walks forward one step at a time to the current shape.', null, '3 50 2 nil'],
  ]},
  body:`<p>Store a <b>version number</b> in every save. Each schema change gets a small migration function that upgrades data <b>by exactly one version</b>. On load, apply them in order until the data is current.</p>
<p>Migrations are written once and never edited afterwards. A save from two years ago still loads, because the whole chain is still there.</p>`,
  uses:[`<b>Renaming fields</b>, changing shapes, splitting currencies, re-balancing values.`],
  gotchas:[`Migrate, <b>then</b> reconcile defaults.`,
           `Never load a save whose version is <b>newer</b> than the code (it happens during staged updates). Kick or retry instead of overwriting it with old code.`,
           `Test migrations on copies of real old saves.`]
});

T({
  id:'sv-validate', title:'Validating before saving', short:'refuse NaN, wrong types and impossible values', sig:'local ok, reason = Validate(data)',
  ex:{code:`
local function Validate(d): (boolean, string?)
    if type(d.gold) ~= "number" or d.gold ~= d.gold then return false, "gold not a number" end
    if d.gold < 0 or d.gold > 1e12 then return false, "gold out of range" end
    if d.gold % 1 ~= 0 then return false, "gold not whole" end
    if type(d.name) ~= "string" or #d.name > 20 then return false, "bad name" end
    return true
end

print(Validate({ gold = 120, name = "Ana" }))
print(Validate({ gold = 0 / 0, name = "Ana" }))
print(Validate({ gold = -5, name = "Ana" }))
print(Validate({ gold = 10.5, name = "Ana" }))`,
  steps:[
    [2, '<code>d.gold ~= d.gold</code> is only true for <b>NaN</b>. A NaN reaching a save corrupts every maths operation it touches.'],
    [9, '', null, 'true'],
    [10, '0/0 is NaN.', null, 'false gold not a number'],
    [11, '', null, 'false gold out of range'],
    [12, '', null, 'false gold not whole'],
  ]},
  body:`<p>Bugs (and exploits) can put garbage into player data: negative currency, NaN, infinity, fractions, a 5,000-character string, an Instance. Once saved, it's permanent. <b>Validate before every save</b>, and refuse to save (and log loudly) if anything is wrong, keeping the last good data instead.</p>`,
  uses:[`<b>Every save call</b>, as the last gate.`,
        `<b>Remote input</b> that ends up in saved data (names, build layouts).`],
  gotchas:[`<code>math.huge</code> passes a plain number check. Include a range check.`,
           `DataStores reject some values outright (functions, Instances, mixed tables). Validate shapes too.`]
});

T({
  id:'sv-dirty', title:'Dirty flags and autosave', short:'save only when something changed', sig:'profile.dirty = true on change · autosave every N s if dirty',
  ex:{code:`
local writes = 0
local profile = { data = { coins = 0 }, dirty = false }

local function AddCoins(n)
    profile.data.coins += n
    profile.dirty = true
end

local function AutosaveTick()
    if not profile.dirty then return end
    writes += 1
    profile.dirty = false
    print("saved coins = " .. profile.data.coins)
end

AutosaveTick()
AddCoins(10) AddCoins(5)
AutosaveTick()
AutosaveTick()
print(writes)`,
  steps:[
    [2, 'Data plus a flag saying "changed since the last save".', {profile:'{ coins = 0, dirty = false }'}],
    [16, 'Nothing changed, so no write.'],
    [17, 'Changes set the flag. Two changes, still one pending save.', {profile:'{ coins = 15, dirty = true }'}],
    [18, 'The autosave writes once and clears the flag.', {profile:'{ coins = 15, dirty = false }', writes:'1'}, 'saved coins = 15'],
    [19, 'Nothing new, so it\'s skipped.'],
    [20, '', null, '1'],
  ]},
  body:`<p>DataStores have request budgets. Saving on every coin pickup will hit them. Instead, mark data <b>dirty</b> when it changes and run an <b>autosave loop</b> (every 1–5 minutes) that writes only dirty profiles. Always save once more on <code>PlayerRemoving</code> and in <code>game:BindToClose</code>.</p>`,
  uses:[`<b>Player profiles</b>, global leaderboards, guild data.`],
  gotchas:[`Clear the flag <b>before</b> the write yields, and set it again if the write fails, so changes made during the save aren't lost.`,
           `Stagger autosaves across players so a 50-player server doesn't save all at once.`]
});

T({
  id:'sv-cas', title:'Compare-and-set updates', short:'UpdateAsync with a transform', sig:'store:UpdateAsync(key, function(old) return new end)',
  ex:{code:`
-- A fake store with UpdateAsync semantics: transform the latest value, retry if it changed meanwhile.
local stored = { value = { tokens = 10 }, version = 1 }

local function UpdateAsync(transform)
    while true do
        local seenVersion = stored.version
        local new = transform(table.clone(stored.value))
        if new == nil then return nil end
        if stored.version == seenVersion then
            stored.value, stored.version = new, stored.version + 1
            return new
        end
        print("conflict, retrying")
    end
end

local result = UpdateAsync(function(old)
    if old.tokens < 3 then return nil end
    old.tokens -= 3
    return old
end)
print(result.tokens, stored.version)`,
  steps:[
    [2, 'The current saved value, with a version counter (Roblox tracks this for you).', {stored:'{ value = { tokens = 10 }, version = 1 }'}],
    [17, 'Instead of "get, change, set", pass a <b>transform</b> that receives the latest value.'],
    [6, 'Remember which version we read.', {seenVersion:'1'}],
    [18, 'Returning nil cancels the write without saving anything.'],
    [9, 'Only commit if nobody else wrote since we read. Otherwise run the transform again on the fresh value.', {stored:'{ value = { tokens = 7 }, version = 2 }'}],
    [22, '', null, '7 2'],
  ]},
  body:`<p><code>GetAsync</code> then <code>SetAsync</code> has a race: two servers read 10 tokens, both subtract 3, both write 7, and one purchase is lost. <code>UpdateAsync</code> fixes it by giving you the <b>latest</b> value and only committing if it hasn't changed meanwhile, re-running your function if it has.</p>
<p>So the transform must be <b>pure</b>: no side effects, because it may run more than once.</p>`,
  uses:[`<b>Cross-server data</b>: global counters, trades, gifting, guild banks.`,
        `<b>Player data saves</b>, as the safer default over SetAsync.`],
  gotchas:[`Don't give rewards inside the transform. Give them after UpdateAsync succeeds.`,
           `The transform can't yield.`]
});

T({
  id:'sv-lock', title:'Session locking', short:'one server owns a profile at a time', sig:'data.lock = { jobId, time } · reject if another live lock exists',
  ex:{code:`
local LOCK_TIMEOUT = 1800
local saved = { coins = 50, lock = { job = "server-A", time = 1000 } }

local function TryClaim(job, now)
    local lock = saved.lock
    if lock and lock.job ~= job and now - lock.time < LOCK_TIMEOUT then
        return false, "locked by " .. lock.job
    end
    saved.lock = { job = job, time = now }
    return true
end

print(TryClaim("server-B", 1200))
print(TryClaim("server-B", 3000))
print(saved.lock.job)`,
  steps:[
    [2, 'Server A loaded this profile and stamped a lock on it.', {saved:'{ coins = 50, lock = { job = "server-A", time = 1000 } }'}],
    [13, 'The player hops to server B quickly. A\'s lock is still fresh, so B must not load and later overwrite.', null, 'false locked by server-A'],
    [14, 'Much later, A clearly died without releasing. The stale lock expired, so B takes over.', {saved:'{ coins = 50, lock = { job = "server-B", time = 3000 } }'}, 'true'],
    [15, '', null, 'server-B'],
  ]},
  body:`<p>When a player switches servers quickly, the old server may still be saving while the new one loads. Without care, the old server's late save overwrites progress made on the new one (<b>duplication and rollback bugs</b>).</p>
<p>A <b>session lock</b> stores which server owns the data (inside the save, claimed with UpdateAsync). Other servers wait, retry, or give up. A timeout handles servers that crashed holding a lock. Libraries like ProfileStore implement this carefully.</p>`,
  uses:[`<b>Any game with trading or valuable items</b>, where duplication matters.`],
  gotchas:[`Claim and release the lock with UpdateAsync, never Get then Set.`,
           `Release on leave and in BindToClose, or players wait for the timeout on their next join.`]
});

T({
  id:'sv-budget', title:'Size budgets', short:'measure the encoded size', sig:'#HttpService:JSONEncode(data) < LIMIT',
  ex:{code:`
local function ApproxSize(v): number
    local t = type(v)
    if t == "number" then return #tostring(v)
    elseif t == "string" then return #v + 2
    elseif t == "boolean" then return 5
    elseif t == "table" then
        local n = 2
        for k, item in v do n += ApproxSize(k) + ApproxSize(item) + 2 end
        return n
    end
    return 4
end

local build = {}
for i = 1, 300 do build[i] = { partType = "Block", x = i, y = 0, z = 0 } end
print(ApproxSize(build))

local compact = {}
for i = 1, 300 do compact[i] = { 1, i, 0, 0 } end
print(ApproxSize(compact))`,
  steps:[
    [1, 'A rough stand-in for <code>#HttpService:JSONEncode(data)</code>, which is how Roblox measures save size.'],
    [15, '300 placed blocks with descriptive keys.', {build:'{ {partType="Block", x, y, z} ×300 }'}],
    [16, 'Keys and type names are repeated 300 times.', null, '13586'],
    [19, 'The same data as positional arrays with a numeric type ID.', {compact:'{ {1, x, 0, 0} ×300 }'}],
    [20, 'About half the size, before any buffer tricks.', null, '7286'],
  ]},
  body:`<p>DataStore values have a size limit (currently 4 MB per key), and big saves are slow to load and save. Building games, inventories with item history and logs are what usually hit it.</p>
<p>Measure the encoded size during development and in production (log the largest saves). Shrink with short keys, positional arrays, IDs instead of names, and buffers for bulk data.</p>`,
  uses:[`<b>Building and sandbox games</b>, large inventories, replay data.`],
  gotchas:[`The approximation is illustrative. Measure with <code>HttpService:JSONEncode</code> in Studio.`,
           `Split huge data across several keys only with a plan for keeping them consistent.`]
});

T({
  id:'sv-backup', title:'Backups and rollbacks', short:'keep history so mistakes can be undone', sig:'OrderedDataStore / versioned keys',
  ex:{code:`
local history = {}
local MAX_HISTORY = 3

local function SaveWithHistory(data, timestamp)
    table.insert(history, 1, { at = timestamp, data = table.clone(data) })
    if #history > MAX_HISTORY then table.remove(history) end
end

local function RestoreBefore(timestamp)
    for _, entry in history do
        if entry.at < timestamp then return table.clone(entry.data) end
    end
    return nil
end

SaveWithHistory({ coins = 100 }, 10)
SaveWithHistory({ coins = 140 }, 20)
SaveWithHistory({ coins = 999999 }, 30) -- an exploit or bug
local restored = RestoreBefore(30)
print(#history, restored.coins)`,
  steps:[
    [1, 'Keep the last few saves, newest first.', {history:'{ }'}],
    [16, '', {history:'{ t10 }'}],
    [17, '', {history:'{ t20, t10 }'}],
    [18, 'A bad value gets saved…', {history:'{ t30 (999999), t20, t10 }'}],
    [19, '…but the save before the incident still exists.', {restored:'{ coins = 140 }'}],
    [20, '', null, '3 140'],
  ]},
  body:`<p>Validation can't catch every bug. Keep <b>history</b> so you can roll a player back. Roblox DataStores keep versions of each key (<code>ListVersionsAsync</code>/<code>GetVersionAsync</code>). You can also keep your own snapshots for faster support tooling.</p>
<p>Pair it with logging: when coins jump by a million, you want to know when and from where.</p>`,
  uses:[`<b>Support tools</b> to restore players after bugs or compromised accounts.`,
        `<b>Undoing</b> a bad live update.`],
  gotchas:[`Rolling back one player in a trade economy can duplicate items the other side received. Plan for it.`]
});
})();
