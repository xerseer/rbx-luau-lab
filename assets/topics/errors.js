(function(){
"use strict";
const T = Lab.subject({
  id:'errors', title:'Errors & recovery', glyph:'error',
  blurb:'Throwing, catching and recovering: pcall, error levels, error objects, tracebacks, retries and cleanup that always runs.'
});
const S = 'ServerScriptService.Script';

T({
  id:'er-pcall', title:'Catching errors with pcall', short:'ok, result = pcall(fn, ...)', sig:'pcall(fn, ...) -> (true, ...results) | (false, err)',
  ex:{code:`
local function Divide(a: number, b: number): number
    if b == 0 then
        error("divide by zero")
    end
    return a / b
end

local ok, result = pcall(Divide, 10, 4)
print(ok, result)

ok, result = pcall(Divide, 1, 0)
print(ok, result)
print("still running")`,
  steps:[
    [8, '<code>pcall</code> ("protected call") calls <code>Divide(10, 4)</code> and catches any error.'],
    [5, 'No error, so it returns normally.'],
    [8, 'pcall returns <code>true</code> then the function\'s own results.', {ok:'true', result:'2.5'}],
    [9, '', null, 'true 2.5'],
    [11, 'This time b is 0…'],
    [3, '<code>error</code> stops the function at once. Nothing after it runs.'],
    [11, 'pcall catches it and returns <code>false</code> plus the error message, with the script name and line added.', {ok:'false', result:`"${S}:4: divide by zero"`}],
    [12, '', null, `false ${S}:4: divide by zero`],
    [13, 'The script keeps going. Without pcall it would have stopped at the error.', null, 'still running'],
  ]},
  body:`<p>An error unwinds the stack until something catches it. If nothing does, the script stops and the error goes to the Output. <code>pcall(fn, ...)</code> runs <code>fn</code> and catches any error inside it.</p>
<ul><li>Success: <code>true</code> followed by <code>fn</code>'s return values.</li><li>Failure: <code>false</code> followed by the error value.</li></ul>
<p>Pass the function and its arguments separately (<code>pcall(Divide, 1, 0)</code>), or wrap the call in an anonymous function when you need a method call: <code>pcall(function() return store:GetAsync(key) end)</code>.</p>`,
  uses:[`<b>Anything that talks to the outside world</b>: DataStores, HTTP, MarketplaceService, Teleports.`,
        `<b>Running untrusted or plugin code</b> without letting it crash yours.`,
        `<b>Isolating</b> one broken system so the rest of the game keeps working.`],
  gotchas:[`Don't wrap everything in pcall. Hiding bugs is worse than crashing. Catch where you can actually <b>do something</b> about the failure.`,
           `<code>pcall(obj.Method, obj, ...)</code> works. <code>pcall(obj:Method())</code> calls it first and passes the result. That's a classic mistake.`]
});

T({
  id:'er-levels', title:'error(message, level)', short:'who gets blamed', sig:'error(message, level?)  level 1 = here, 2 = my caller, 0 = no position',
  ex:{code:`
local function SetSpeed(speed: number)
    if speed < 0 then
        error("speed must be >= 0", 2)
    end
    return speed
end

local function Configure()
    SetSpeed(-5)
end

print(pcall(Configure))
print(pcall(error, "plain message", 0))`,
  steps:[
    [12, 'Run <code>Configure</code>, which calls <code>SetSpeed(-5)</code>.'],
    [9, ''],
    [3, 'Level <b>2</b> means "blame whoever called me". The bug is in the caller passing -5, not in <code>SetSpeed</code>.'],
    [12, 'The position points at line 9 (the bad call), not line 3.', null, `false ${S}:9: speed must be >= 0`],
    [13, 'Level <b>0</b> adds no position at all, just the message.', null, 'false plain message'],
  ]},
  body:`<p>When <code>error</code> is given a string, Luau adds a <code>script:line:</code> prefix. The <b>level</b> chooses which line:</p>
<ul><li><code>1</code> (the default): the line that called <code>error</code>.</li><li><code>2</code>: the line that called <b>this function</b>. Use it in validation helpers, so the message points at the mistake.</li><li><code>0</code>: no prefix. Good for messages shown to players or matched by code.</li></ul>`,
  uses:[`<b>Library and module APIs</b> that check their arguments.`,
        `<b>Clean messages</b> for UI and logs with level 0.`],
  gotchas:[`Matching on error strings is fragile because the prefix changes with script names and line numbers. Use error objects (next topic) for errors code should react to.`,
           `Levels only affect string errors. Table errors are passed through untouched.`]
});

T({
  id:'er-objects', title:'Error objects', short:'error({ code = ..., message = ... })', sig:'error({ code = "NotEnoughGold", need = 50 })',
  ex:{code:`
local function Buy(gold: number, price: number)
    if gold < price then
        error({ code = "NotEnoughGold", need = price - gold })
    end
    return gold - price
end

local ok, err = pcall(Buy, 30, 80)
if not ok and type(err) == "table" and err.code == "NotEnoughGold" then
    print(\`You need {err.need} more gold\`)
elseif not ok then
    error(err, 0)
end`,
  steps:[
    [8, 'Try to buy an 80-gold item with 30 gold.'],
    [3, '<code>error</code> can throw <b>any value</b>. Here it\'s a table with a code and details.'],
    [8, 'pcall hands back the exact same table. No string prefix is added.', {ok:'false', err:'{ code = "NotEnoughGold", need = 50 }'}],
    [9, 'Check the <b>code</b>, not the wording of a message.'],
    [10, 'React with real data from the error.', null, 'You need 50 more gold'],
    [12, 'Anything you <b>didn\'t</b> expect gets re-thrown unchanged, so real bugs still surface.'],
  ]},
  body:`<p>Errors that code should <b>react to</b> work better as tables than strings. A table can carry a stable <code>code</code> to branch on and any data the handler needs.</p>
<p>The pattern: catch, check for the codes you know how to handle, and <b>re-throw everything else</b>. Swallowing unknown errors hides bugs.</p>`,
  uses:[`<b>Purchase and trade validation</b> with player-friendly messages.`,
        `<b>Network handlers</b> that turn known failures into a response code.`],
  gotchas:[`Table errors have no position info and no traceback. Add a <code>message</code> field, and use <code>xpcall</code> with <code>debug.traceback</code> while debugging.`,
           `Roblox shows table errors in the Output as <code>table: 0x…</code> unless the table has a <code>__tostring</code>.`,
           `For expected outcomes ("not enough gold") many teams prefer returning a result over throwing. See <b>Results instead of throws</b>.`]
});

T({
  id:'er-xpcall', title:'xpcall and tracebacks', short:'xpcall(fn, handler, ...)', sig:'xpcall(fn, handler, ...)   ·   debug.traceback(msg?, level?)',
  ex:{code:`
local function Inner()
    local data = nil
    return data.value
end

local function Outer()
    return Inner()
end

local ok, report = xpcall(Outer, function(err)
    return { message = err, trace = debug.traceback(nil, 2) }
end)

print(ok)
print(report.message)`,
  steps:[
    [10, '<code>xpcall</code> is pcall with a <b>handler</b> that runs when there\'s an error.'],
    [7, '<code>Outer</code> calls <code>Inner</code>.'],
    [3, 'Indexing nil is a runtime error.'],
    [11, 'The handler runs <b>before the stack unwinds</b>, so <code>debug.traceback</code> can still see <code>Inner</code> and <code>Outer</code>. With plain pcall that information is already gone.', {err:`"${S}:3: attempt to index nil with 'value'"`}],
    [10, 'Whatever the handler returns is what xpcall returns after <code>false</code>.', {ok:'false', report:'{ message = "…", trace = "…Inner…Outer…" }', err:null}],
    [14, '', null, 'false'],
    [15, '', null, `${S}:3: attempt to index nil with 'value'`],
  ]},
  body:`<p><code>xpcall(fn, handler, ...)</code> calls <code>fn</code> with the extra arguments. If it errors, <code>handler(err)</code> runs <b>at the point of the error</b>, before Luau unwinds the stack. That's your one chance to capture a full traceback.</p>
<p>Use it at the top of anything long-running (a game loop, a job runner, a remote handler) so every error is logged with the call chain that led to it.</p>`,
  uses:[`<b>Error reporting</b>: send message + traceback to your analytics or a log.`,
        `<b>Top-level guards</b> around each system's update so one bug doesn't stop the loop.`],
  gotchas:[`If the handler itself errors, you get a generic error in its place. Keep handlers simple.`,
           `<code>debug.traceback</code> output is for humans. Don't parse it.`]
});

T({
  id:'er-assert', title:'assert and guard clauses', short:'assert(cond, msg)', sig:'assert(value, message?) -> value',
  ex:{code:`
local function GiveItem(inventory, itemId: string?, amount: number)
    assert(inventory, "inventory missing")
    local id = assert(itemId, "itemId missing")
    if amount <= 0 then return false end

    inventory[id] = (inventory[id] or 0) + amount
    return true
end

local bag = {}
print(GiveItem(bag, "potion", 2), bag.potion)
print(GiveItem(bag, "potion", 0))
print(pcall(GiveItem, bag, nil, 1))`,
  steps:[
    [11, 'A good call.'],
    [2, '<code>assert</code> errors if its first argument is false or nil. Here it\'s a table, so it passes.'],
    [3, '<code>assert</code> also <b>returns</b> its value, so you can check and assign in one line.', {id:'"potion"'}],
    [4, 'A <b>guard clause</b>: an expected bad input that\'s handled by returning early, not by crashing.'],
    [6, '', {bag:'{ potion = 2 }'}],
    [11, '', {id:null}, 'true 2'],
    [12, 'Amount 0 is a normal "no", not a bug.', null, 'false'],
    [13, 'A missing id <b>is</b> a bug in the caller, so it fails loudly.', null, `false ${S}:3: itemId missing`],
  ]},
  body:`<p>Two different tools for two different jobs:</p>
<ul><li><b><code>assert</code></b> is for things that should <b>never</b> happen if the code is correct: a missing argument or a broken invariant. Failing loudly finds the bug fast.</li>
<li><b>Guard clauses</b> (<code>if bad then return end</code>) are for inputs that <b>can</b> happen in normal play: a player clicking buy with no money, or a remote firing with junk.</li></ul>
<p>Put guards at the top of a function so the main logic below can assume good input.</p>`,
  uses:[`<b>Validating remote arguments</b>: guards (never trust the client) with assert for your own code's invariants.`,
        `<b>Module APIs</b> that should complain loudly when misused.`],
  gotchas:[`The message is built even when the assert passes. Avoid expensive string building in hot code: <code>if not x then error(...) end</code> only builds it on failure.`,
           `Never assert on client input on the server. An exploiter can spam errors into your logs. Use guards.`]
});

T({
  id:'er-result', title:'Results instead of throws', short:'return nil, "reason"', sig:'local value, err = Try() ; if not value then ... end',
  ex:{code:`
local function ParseLevel(text: string): (number?, string?)
    local n = tonumber(text)
    if not n then return nil, "not a number" end
    if n < 1 or n > 100 then return nil, "out of range" end
    return math.floor(n), nil
end

for _, input in { "42", "abc", "500" } do
    local level, err = ParseLevel(input)
    if level then
        print("level", level)
    else
        print("bad input:", err)
    end
end`,
  steps:[
    [8, 'Try three inputs.', {input:'"42"'}],
    [5, 'Good input returns the value and <code>nil</code> for the error.', {level:'42', err:'nil'}],
    [11, '', null, 'level 42'],
    [3, '"abc" isn\'t a number. Return <code>nil</code> plus a reason. Nothing is thrown.', {input:'"abc"', level:'nil', err:'"not a number"'}],
    [13, '', null, 'bad input: not a number'],
    [4, '', {input:'"500"', err:'"out of range"'}],
    [13, '', null, 'bad input: out of range'],
  ]},
  body:`<p>Luau's own library often reports failure by returning <code>nil</code> plus a message (<code>tonumber</code> returns nil, <code>string.find</code> returns nil). Doing the same in your code makes expected failures <b>visible in the function's type</b>: <code>(number?, string?)</code>. Callers can't forget to handle them without the type checker noticing.</p>
<p>Rule of thumb: <b>return</b> for outcomes the caller should plan for; <b>throw</b> for bugs and broken assumptions.</p>`,
  uses:[`<b>Parsing</b> chat commands, codes and settings.`,
        `<b>Game rules</b>: CanAfford, CanEquip, CanTeleport.`,
        `<b>Wrapping pcall</b> into a clean <code>value, err</code> API for the rest of your code.`],
  gotchas:[`A function that can return <code>false</code> as a valid value can't use "falsy means error". Return an explicit <code>ok</code> flag first instead.`,
           `Don't mix styles inside one module. Callers shouldn't have to guess whether to pcall.`]
});

T({
  id:'er-retry', title:'Retry with backoff', short:'try, wait longer, try again', sig:'for attempt = 1, MAX do ... task.wait(BASE * 2 ^ (attempt - 1)) end',
  ex:{code:`
local failuresLeft = 2
local function FlakySave(data)
    if failuresLeft > 0 then
        failuresLeft -= 1
        error("request throttled", 0)
    end
    return "saved " .. data
end

local function Retry(fn, maxAttempts: number, ...)
    local lastErr
    for attempt = 1, maxAttempts do
        local ok, result = pcall(fn, ...)
        if ok then return true, result end
        lastErr = result
        local delay = 0.5 * 2 ^ (attempt - 1)
        print(\`attempt {attempt} failed, waiting {delay}s\`)
        -- task.wait(delay)
    end
    return false, lastErr
end

print(Retry(FlakySave, 4, "coins=10"))`,
  steps:[
    [23, 'Save with up to 4 attempts. The fake service fails twice first.', {failuresLeft:'2'}],
    [13, 'Attempt 1 fails.', {attempt:'1', failuresLeft:'1', lastErr:'"request throttled"'}],
    [17, 'Wait 0.5 s before the next try (commented out so the demo runs instantly).', {delay:'0.5'}, 'attempt 1 failed, waiting 0.5s'],
    [17, 'Attempt 2 fails. The wait doubles to 1 s.', {attempt:'2', failuresLeft:'0', delay:'1'}, 'attempt 2 failed, waiting 1s'],
    [14, 'Attempt 3 succeeds. Return straight away.', {attempt:'3'}],
    [23, '', null, 'true saved coins=10'],
  ]},
  body:`<p>Network-style calls (DataStores, HTTP, Teleport) fail now and then for reasons that fix themselves: throttling, a busy server, a blip. The fix is to <b>retry</b>, but not immediately and not forever.</p>
<p><b>Exponential backoff</b> doubles the wait each time (0.5, 1, 2, 4 s), so a struggling service isn't hammered. Give up after a few attempts and report the last error.</p>`,
  uses:[`<b>DataStore</b> loads and saves (see Roblox's DataStore limits).`,
        `<b>HttpService</b> requests to your own backend.`,
        `<b>TeleportService</b> calls that occasionally fail.`],
  gotchas:[`Only retry errors that might go away. A bad argument will fail every time.`,
           `Add a little random jitter to the delay so many servers don't retry at the same moment.`,
           `Retrying a non-idempotent action (like "add 10 coins") can apply it twice if the first attempt really did succeed. Design saves as "set to X", not "add X".`]
});

T({
  id:'er-finally', title:'Cleanup that always runs', short:'try / finally in Luau', sig:'local ok, err = pcall(work); cleanup(); if not ok then error(err, 0) end',
  ex:{code:`
local busy = false

local function WithLock(fn)
    if busy then return false, "busy" end
    busy = true
    local ok, err = pcall(fn)
    busy = false
    if not ok then error(err, 0) end
    return true
end

print(pcall(WithLock, function() error("craft failed", 0) end))
print(busy)
print(WithLock(function() print("crafting") end))`,
  steps:[
    [1, 'A flag that must <b>never</b> be left stuck on true.', {busy:'false'}],
    [12, 'Run a job that errors, inside the lock.'],
    [5, 'Take the lock.', {busy:'true'}],
    [6, 'The job errors, but pcall catches it so we can clean up first.', {ok:'false', err:'"craft failed"'}],
    [7, 'Release the lock <b>whatever happened</b>.', {busy:'false'}],
    [8, 'Then re-throw the original error so the caller still knows it failed.'],
    [12, '', {ok:null, err:null}, 'false craft failed'],
    [13, 'The lock was released despite the error.', null, 'false'],
    [14, 'The next job can run.', {busy:'false'}, ['crafting', 'true']],
  ]},
  body:`<p>Luau has no <code>try … finally</code>, but pcall gives you the same thing: <b>catch, clean up, re-throw</b>. Anything you set up (a busy flag, a debounce, a temporary part, a connection) gets undone even when the work in the middle explodes.</p>
<p>Without this, one error leaves a player permanently "busy", or a door permanently locked.</p>`,
  uses:[`<b>Debounces and locks</b> on purchases, crafting and trades.`,
        `<b>Temporary state</b>: anchoring a character during a cutscene, then always restoring it.`],
  gotchas:[`Re-throw with level 0 (or re-throw the table) so you don't add a second position prefix.`,
           `If the work yields (<code>task.wait</code>, DataStore calls), the lock is held across frames. That's fine, but make sure every path releases it.`]
});
})();
