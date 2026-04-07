-- Hammerspoon macro: automates repetitive UI interactions (mouse clicks + typing)
-- on a specific screen layout, filling a grid of entries with labeled keys.

-- Pauses execution for a given number of milliseconds
local function sleepMs(ms) hs.timer.usleep(ms * 1000) end

-- Moves the mouse to (x, y) and performs a left click
local function clickAt(x, y)
  hs.mouse.absolutePosition({ x = x, y = y })
  hs.eventtap.leftClick({ x = x, y = y })
end

-- Types the given text at the current cursor position
local function typeText(text)
  hs.eventtap.keyStrokes(text)
end

-- Replaces placeholders like {name} in a string with values from the vars table
local function replaceVars(text, vars)
  return (text:gsub("{([%w_]+)}", function(k)
    return tostring(vars[k] or ("{" .. k .. "}"))
  end))
end

-- Fixed screen coordinates for the UI elements we need to interact with
local FOCUS_X, FOCUS_Y = 2776, 59       -- Click target to bring the app window into focus
local INPUT_X, INPUT_Y = 3687, 667      -- The text input field where we type the key name
local MENU_OPEN_X, MENU_OPEN_Y = 4031, 721  -- Button that opens the item picker menu
local ADD_X, ADD_Y = 4016, 855          -- "Add" button to confirm each entry

-- How long to wait (in ms) between each action, so the UI has time to respond
local D_FOCUS = 400
local D_BEFORE_TYPE = 400
local D_AFTER_TYPE = 400
local D_AFTER_MENU_OPEN = 400
local D_AFTER_ITEM_PICK = 400
local D_AFTER_ADD = 400

-- Grid layout: 6 columns × 12 rows = 72 total clickable cells
local GRID_COLS = 6
local GRID_ROWS = 12
local GRID_TOTAL = GRID_COLS * GRID_ROWS -- 72
local GRID_X = { 3924, 3967, 4008, 4050, 4092, 4132 }  -- X positions of each column
local GRID_Y_START = 775   -- Y position of the first row
local GRID_Y_STEP = 41     -- Vertical distance between rows

-- Converts a 1-based index into (x, y) screen coordinates within the grid
-- Returns nil if the index is out of bounds
local function gridPos(index)
  local zero = index - 1
  local row = math.floor(zero / GRID_COLS)
  local col = (zero % GRID_COLS) + 1
  if row >= GRID_ROWS then
    return nil, nil
  end
  return GRID_X[col], (GRID_Y_START + row * GRID_Y_STEP)
end

-- Returns the label for a given entry index.
-- Looks it up in vars (e.g. vars["key3"]), or falls back to the name "key3" itself.
local function keyForIndex(index, vars)
  local name = "key" .. tostring(index)
  local v = vars[name]
  if v ~= nil and v ~= "" then
    return tostring(v)
  end
  return name
end

-- Main function: runs the automation loop
-- opts can override timing values and supply custom key labels via opts.vars
local function run(opts)
  opts = opts or {}
  local vars = opts.vars or {}
  local totalEntries = math.min(opts.totalEntries or GRID_TOTAL, GRID_TOTAL)

  -- Use custom timings if provided, otherwise fall back to the defaults above
  local dFocus = opts.dFocus or D_FOCUS
  local dBeforeType = opts.dBeforeType or D_BEFORE_TYPE
  local dAfterType = opts.dAfterType or D_AFTER_TYPE
  local dAfterMenuOpen = opts.dAfterMenuOpen or D_AFTER_MENU_OPEN
  local dAfterItemPick = opts.dAfterItemPick or D_AFTER_ITEM_PICK
  local dAfterAdd = opts.dAfterAdd or D_AFTER_ADD

  -- Initial click to make sure the target app is focused before we start
  clickAt(FOCUS_X, FOCUS_Y)
  sleepMs(dFocus)

  -- Loop through each entry, performing the full sequence of actions for each one
  for i = 1, totalEntries do
    -- Re-focus the app window at the start of every iteration (keeps things stable)
    clickAt(FOCUS_X, FOCUS_Y)
    sleepMs(dFocus)

    -- Click the text input and type the label for this entry
    clickAt(INPUT_X, INPUT_Y)
    sleepMs(dBeforeType)
    typeText(replaceVars(keyForIndex(i, vars), vars))
    sleepMs(dAfterType)

    -- Open the item picker menu
    clickAt(MENU_OPEN_X, MENU_OPEN_Y)
    sleepMs(dAfterMenuOpen)

    -- Click the grid cell that corresponds to this entry's position
    local itemX, itemY = gridPos(i)
    if not itemX then break end  -- Stop if we've gone out of grid bounds
    clickAt(itemX, itemY)
    sleepMs(dAfterItemPick)

    -- Click "Add" to confirm and save this entry
    clickAt(ADD_X, ADD_Y)
    sleepMs(dAfterAdd)
  end
end

-- Build a simple vars table: key1 = "key1", key2 = "key2", ... key71 = "key71"
-- These are the labels that will be typed into the input field for each entry
local vars = {}
for i = 1, 71 do
  vars["key" .. i] = "key" .. i
end

-- Run the macro for all 72 grid entries using the labels defined above
run({
  vars = vars,
  totalEntries = 72
})