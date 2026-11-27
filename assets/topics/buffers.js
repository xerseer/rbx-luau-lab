(function(){
"use strict";
const T = Lab.subject({
  id:'buffer', title:'Buffers & binary data', glyph:'buffer', level:'Advanced',
  blurb:'Raw bytes with the buffer library: sizes and ranges, packing records, strings, cursor-based writers, varints, bit packing and delta encoding.'
});

T({
  id:'bf-basics', title:'Bytes in a buffer', short:'buffer.create · write · read', sig:'buffer.create(size)  buffer.writeu8(b, offset, v)  buffer.readu8(b, offset)',
  ex:{code:`
local b = buffer.create(4)

buffer.writeu8(b, 0, 255)
buffer.writeu8(b, 1, 16)
buffer.writeu16(b, 2, 1000)

print(buffer.len(b))
print(buffer.readu8(b, 0), buffer.readu8(b, 1), buffer.readu16(b, 2))
print(buffer.readu8(b, 2), buffer.readu8(b, 3))`,
  steps:[
    [1, 'A buffer is a fixed block of bytes, all zero to start. Offsets start at <b>0</b>, not 1.', {b:'[00 00 00 00]'}],
    [3, 'One byte holds 0 to 255.', {b:'[FF 00 00 00]'}],
    [4, '', {b:'[FF 10 00 00]'}],
    [5, 'A <code>u16</code> takes two bytes. 1000 = 0x03E8, stored <b>little-endian</b> (low byte first).', {b:'[FF 10 E8 03]'}],
    [7, '', null, '4'],
    [8, 'Read back with the same types and offsets.', null, '255 16 1000'],
    [9, 'Reading the two halves separately shows the byte order: 0xE8 = 232, 0x03 = 3.', null, '232 3'],
  ]},
  body:`<p>A <code>buffer</code> is a fixed-size block of raw bytes. You decide exactly what goes where. That makes it the most compact way to store or send data in Luau, and very fast (especially with native code).</p>
<p>Every read and write names a <b>type</b> (<code>u8</code>, <code>i16</code>, <code>u32</code>, <code>f32</code>, <code>f64</code>…) and a <b>byte offset</b> starting at 0. Multi-byte numbers are little-endian.</p>`,
  uses:[`<b>Network messages</b>: RemoteEvents carry buffers, often many times smaller than tables.`,
        `<b>Compact save data</b> for big builds or maps.`,
        `<b>Binary file formats</b> and fast lookup tables.`],
  gotchas:[`Reading or writing past the end errors. The size is fixed at creation.`,
           `You must read with the same layout you wrote with. The buffer doesn't remember types.`]
});

T({
  id:'bf-sizes', title:'Picking number types', short:'u8 i8 u16 i16 u32 i32 f32 f64', sig:'u8: 0..255 · i16: −32768..32767 · f32: ~7 digits · f64: exact Luau number',
  ex:{code:`
local b = buffer.create(16)

buffer.writeu8(b, 0, 300)
buffer.writei8(b, 1, -5)
buffer.writef32(b, 2, 0.1)
buffer.writef64(b, 6, 0.1)

print(buffer.readu8(b, 0))
print(buffer.readi8(b, 1), buffer.readu8(b, 1))
print(buffer.readf32(b, 2))
print(buffer.readf64(b, 6))`,
  steps:[
    [3, '300 doesn\'t fit in one byte. It wraps round: 300 − 256 = 44.', {'[0]':'u8 44'}],
    [4, 'A signed byte holds −128 to 127. −5 is stored as 251.', {'[1]':'i8 -5'}],
    [5, 'An <code>f32</code> (4 bytes) keeps about 7 significant digits.', {'[2..5]':'f32 0.1 (approx)'}],
    [6, 'An <code>f64</code> (8 bytes) is exactly a Luau number.', {'[6..13]':'f64 0.1'}],
    [8, '', null, '44'],
    [9, 'The same byte read as signed and as unsigned.', null, '-5 251'],
    [10, 'f32 loses precision.', null, '0.10000000149011612'],
    [11, '', null, '0.1'],
  ]},
  body:`<p>Choosing the smallest type that fits is where buffers save space:</p>
<ul><li><b>u8</b> (1 byte, 0–255): counts, small IDs, flags, percentages.</li><li><b>i16 / u16</b> (2 bytes): grid coordinates, health, item IDs.</li><li><b>u32 / i32</b> (4 bytes): big counters, timestamps.</li><li><b>f32</b> (4 bytes): positions and rotations where ~7 digits is plenty.</li><li><b>f64</b> (8 bytes): anything that must round-trip exactly.</li></ul>`,
  uses:[`<b>Position snapshots</b> as f32 or quantised i16.`,
        `<b>Inventories</b> as u16 item ID + u8 count.`],
  gotchas:[`Out-of-range integers wrap silently. Clamp or validate before writing.`,
           `Currency and anything players compare exactly should never be stored as f32.`]
});

T({
  id:'bf-struct', title:'Packing a record', short:'a fixed layout per entry', sig:'entry = offset + i * RECORD_SIZE',
  ex:{code:`
-- Layout per enemy: u16 id, i16 x, i16 z, u8 hp  =  7 bytes
local RECORD = 7

local function Pack(enemies)
    local b = buffer.create(#enemies * RECORD)
    for i, e in enemies do
        local o = (i - 1) * RECORD
        buffer.writeu16(b, o, e.id)
        buffer.writei16(b, o + 2, e.x)
        buffer.writei16(b, o + 4, e.z)
        buffer.writeu8(b, o + 6, e.hp)
    end
    return b
end

local packed = Pack({ { id = 12, x = -40, z = 300, hp = 90 }, { id = 13, x = 5, z = -2, hp = 100 } })
local o = 1 * RECORD
print(buffer.len(packed), buffer.readu16(packed, o), buffer.readi16(packed, o + 4), buffer.readu8(packed, o + 6))`,
  steps:[
    [1, 'Decide the layout once and write it down. This is the "schema".'],
    [5, 'Two enemies × 7 bytes = 14 bytes in total.', {b:'14 bytes'}],
    [7, 'Each record starts at a fixed offset, so record <i>i</i> is at <code>(i − 1) × 7</code>.', {o:'0'}],
    [11, '', {o:'7'}],
    [17, 'Jump straight to the second record without reading the first.', {packed:'[0C 00 D8 FF 2C 01 5A | 0D 00 05 00 FE FF 64]'}],
    [18, '', null, '14 13 -2 100'],
  ]},
  body:`<p>When every entry has the same fields, give each a <b>fixed-size record</b>. The buffer becomes an array of structs: entry <i>i</i> lives at <code>i × size</code>, with each field at a known offset inside it.</p>
<p>Two enemies as a table of tables cost hundreds of bytes over the network. Here they cost 14.</p>`,
  uses:[`<b>Replicating many NPCs</b> or projectiles each tick.`,
        `<b>Tile maps</b>, voxel chunks, heightmaps.`],
  gotchas:[`Keep the layout in one place (a constants table or comments) shared by the writer and reader.`,
           `Add a version byte at the start so you can change the layout later.`]
});

T({
  id:'bf-strings', title:'Strings inside buffers', short:'length prefix + bytes', sig:'writeu8(len) · writestring(b, o, s) · readstring(b, o, len)',
  ex:{code:`
local function WriteName(b, o, s)
    buffer.writeu8(b, o, #s)
    buffer.writestring(b, o + 1, s)
    return o + 1 + #s
end

local function ReadName(b, o)
    local len = buffer.readu8(b, o)
    return buffer.readstring(b, o + 1, len), o + 1 + len
end

local b = buffer.create(32)
local o = WriteName(b, 0, "Ana")
o = WriteName(b, o, "Dragonslayer")

local first, next = ReadName(b, 0)
local second = ReadName(b, next)
print(first, second, o)`,
  steps:[
    [12, '', {b:'32 bytes'}],
    [13, 'Write the length first (1 byte), then the characters.', {b:'[03 A n a …]', o:'4'}],
    [14, 'The next string starts right after.', {b:'[03 A n a 0C D r a g o n s l a y e r …]', o:'17'}],
    [16, 'Reading: get the length, then exactly that many bytes. The function also returns where the next item starts.', {first:'"Ana"', next:'4'}],
    [17, '', {second:'"Dragonslayer"'}],
    [18, '', null, 'Ana Dragonslayer 17'],
  ]},
  body:`<p>Strings have variable length, so the reader needs to know where each one ends. The usual answer is a <b>length prefix</b>: write the byte count first, then the bytes. One byte allows up to 255 bytes; use a <code>u16</code> or a varint for longer strings.</p>
<p>Each write returns the new offset, which makes it easy to chain variable-length fields.</p>`,
  uses:[`<b>Player names, chat, item names</b> inside a binary message.`],
  gotchas:[`<code>#s</code> counts <b>bytes</b>, not characters. Emoji and accented letters take several bytes each.`,
           `Variable-length data breaks fixed-offset lookups. Put fixed fields first, or keep an index.`]
});

T({
  id:'bf-writer', title:'A cursor-based writer', short:'grow as you go', sig:'w:U8(v) w:U16(v) w:String(s) ... w:Finish()',
  ex:{code:`
local Writer = {}
Writer.__index = Writer
function Writer.new() return setmetatable({ b = buffer.create(8), o = 0 }, Writer) end
function Writer:Ensure(n)
    local size = buffer.len(self.b)
    if self.o + n <= size then return end
    while size < self.o + n do size *= 2 end
    local bigger = buffer.create(size)
    buffer.copy(bigger, 0, self.b, 0, self.o)
    self.b = bigger
end
function Writer:U16(v) self:Ensure(2) buffer.writeu16(self.b, self.o, v) self.o += 2 end
function Writer:Finish()
    local out = buffer.create(self.o)
    buffer.copy(out, 0, self.b, 0, self.o)
    return out
end

local w = Writer.new()
for i = 1, 6 do w:U16(i * 100) end
local result = w:Finish()
print(buffer.len(result), buffer.readu16(result, 10))`,
  steps:[
    [19, 'Starts with a small 8-byte buffer and a cursor at 0.', {w:'Writer{ size = 8, o = 0 }'}],
    [20, 'Four <code>u16</code> writes fill it…', {w:'Writer{ size = 8, o = 8 }'}],
    [7, '…and the fifth doesn\'t fit, so the size doubles to 16 and the old bytes are copied over.', {w:'Writer{ size = 16, o = 8 }'}],
    [20, '', {w:'Writer{ size = 16, o = 12 }'}],
    [21, '<code>Finish</code> trims to the exact length used.', {result:'12 bytes'}],
    [22, 'The sixth value (600) is at offset 10.', null, '12 600'],
  ]},
  body:`<p>Buffers have a fixed size, but you often don't know the final size up front. A small <b>writer</b> object keeps a cursor, grows the buffer by doubling when needed (like a table does), and trims at the end. A matching <b>reader</b> keeps its own cursor so fields can be read in order without manual offsets.</p>`,
  uses:[`<b>Serialising</b> whole game states, builds or replays.`,
        `<b>Any message</b> mixing fixed and variable-length fields.`],
  gotchas:[`Doubling keeps total copying low (amortised constant per write).`,
           `Libraries such as Squash and Blink generate writers and readers for you from a schema.`]
});

T({
  id:'bf-varint', title:'Varints: small numbers, small bytes', short:'7 bits per byte + continue flag', sig:'while v >= 128 do write(v % 128 + 128); v //= 128 end; write(v)',
  ex:{code:`
local function WriteVarint(b, o, v)
    while v >= 128 do
        buffer.writeu8(b, o, v % 128 + 128)
        v //= 128
        o += 1
    end
    buffer.writeu8(b, o, v)
    return o + 1
end

local function ReadVarint(b, o)
    local value, shift = 0, 1
    while true do
        local byte = buffer.readu8(b, o)
        o += 1
        value += (byte % 128) * shift
        if byte < 128 then return value, o end
        shift *= 128
    end
end

local b = buffer.create(8)
local after5 = WriteVarint(b, 0, 5)
local after300 = WriteVarint(b, after5, 300)
print(after5, after300 - after5, ReadVarint(b, after5))`,
  steps:[
    [23, '5 is under 128, so it takes <b>one</b> byte.', {after5:'1', b:'[05 …]'}],
    [3, '300 is too big for 7 bits. Write the low 7 bits (44) with the top bit set (+128 = 172), meaning "more follows".', {v:'300'}],
    [7, 'What\'s left, 300 // 128 = 2, fits, so it\'s written without the flag. 300 took <b>two</b> bytes.', {v:'2', b:'[05 AC 02 …]'}],
    [24, '', {after300:'3'}],
    [16, 'Reading: 44 × 1 + 2 × 128 = 300.'],
    [25, '', null, '1 2 300 3'],
  ]},
  body:`<p>Most numbers in games are small (counts, IDs, deltas), but a fixed <code>u32</code> spends 4 bytes on every one. A <b>varint</b> uses 7 bits of each byte for the number and the top bit to mean "another byte follows". 0–127 takes 1 byte, up to 16,383 takes 2, and so on.</p>`,
  uses:[`<b>Counts and lengths</b> in messages.`,
        `<b>Delta-encoded</b> values, which are usually tiny (next topic).`,
        `<b>Item IDs</b> in saves.`],
  gotchas:[`Negative numbers need <b>zigzag</b> encoding first (0, −1, 1, −2 … map to 0, 1, 2, 3 …), or they'd take the maximum number of bytes.`]
});

T({
  id:'bf-bits', title:'Bit packing', short:'buffer.writebits / readbits', sig:'buffer.writebits(b, bitOffset, bitCount, value)',
  ex:{code:`
-- Pack a tile: type (3 bits) | rotation (2 bits) | solid (1 bit) | variant (2 bits) = 8 bits
local b = buffer.create(1)

buffer.writebits(b, 0, 3, 5)  -- type 5
buffer.writebits(b, 3, 2, 3)  -- rotation 3 (270°)
buffer.writebits(b, 5, 1, 1)  -- solid
buffer.writebits(b, 6, 2, 2)  -- variant 2

print(buffer.readu8(b, 0))
print(buffer.readbits(b, 0, 3), buffer.readbits(b, 3, 2), buffer.readbits(b, 5, 1), buffer.readbits(b, 6, 2))`,
  steps:[
    [1, 'Four small fields that together need only 8 bits.'],
    [4, 'Bits 0–2 hold the type (5 = 101).', {b:'bits 101 00 0 00'}],
    [5, 'Bits 3–4 hold the rotation.', {b:'bits 101 11 0 00'}],
    [6, '', {b:'bits 101 11 1 00'}],
    [7, '', {b:'bits 101 11 1 10'}],
    [9, 'All four fields fit in a single byte.', null, '189'],
    [10, '', null, '5 3 1 2'],
  ]},
  body:`<p>Many values need far fewer than 8 bits: a boolean needs 1, a direction 2, a tile type 3–4. <code>buffer.writebits</code> and <code>buffer.readbits</code> write and read any number of bits (up to 32) at any <b>bit</b> offset, so fields can sit back to back with no wasted space.</p>
<p>For older code, the same result comes from <code>bit32.lshift</code>, <code>bit32.band</code> and <code>bit32.bor</code> on a number.</p>`,
  uses:[`<b>Voxel and tile data</b>, input states, flag sets.`,
        `<b>Network snapshots</b> where every bit counts.`],
  gotchas:[`<code>readbits</code>/<code>writebits</code> are newer additions to the buffer library. On older runtimes, use <code>bit32</code>.`,
           `Bit order within a byte is easy to get backwards. Test with known values like the example.`]
});

T({
  id:'bf-delta', title:'Delta encoding', short:'send what changed, not everything', sig:'write(value - previous)',
  ex:{code:`
local times = { 1000, 1003, 1004, 1010, 1011 }

local deltas = {}
local prev = 0
for i, t in times do
    deltas[i] = t - prev
    prev = t
end
print(table.concat(deltas, " "))

local rebuilt, acc = {}, 0
for i, d in deltas do
    acc += d
    rebuilt[i] = acc
end
print(table.concat(rebuilt, " "))`,
  steps:[
    [1, 'Sorted values: each needs 2+ bytes on its own.', {times:'{ 1000, 1003, 1004, 1010, 1011 }'}],
    [6, 'Store the <b>difference</b> from the previous value instead.', {deltas:'{ 1000, 3, 1, 6, 1 }'}],
    [9, 'After the first, every delta fits in one varint byte.', null, '1000 3 1 6 1'],
    [13, 'Decoding adds them back up.', {rebuilt:'{ 1000, 1003, 1004, 1010, 1011 }'}],
    [16, '', null, '1000 1003 1004 1010 1011'],
  ]},
  body:`<p>Consecutive values in games are usually <b>close together</b>: timestamps, sorted IDs, positions from one tick to the next. Storing differences turns big numbers into small ones, which varints (and bit packing) then store in very few bytes.</p>
<p>The same idea at a higher level: send only the <b>fields that changed</b> since the last snapshot, plus a bitmask saying which ones.</p>`,
  uses:[`<b>Position replication</b>: send movement since the last tick.`,
        `<b>Replays</b> and recorded inputs.`,
        `<b>Sorted ID lists</b> in saves.`],
  gotchas:[`One lost or out-of-order delta corrupts everything after it. Send a full value every so often ("keyframes").`,
           `Deltas can be negative, so zigzag them before varint-encoding.`]
});
})();
