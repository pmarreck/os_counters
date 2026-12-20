-- Only trusted code is loaded. Arguments arrive as individual strings.
local Counter = {}
Counter.__index = Counter
local files, stdout, stderr, status
local stopped = {}

local function emit(value)
    stdout[#stdout + 1] = tostring(value)
end

local function warn(message)
    stderr = message:gsub("\n$", "")
end

local function exit(code)
    status = code
    error(stopped)
end

function Counter:new(name)
    return setmetatable({name = name}, self)
end

function Counter:write_value(value)
    if value % 1 ~= 0 or math.abs(value) > 999999999 then
        error("Use integers from -999999999 to 999999999.", 0)
    end
    files[self.name] = value
end

function Counter:read_value()
    return files[self.name]
end

function Counter:create(value)
    if self:read_value() then error("Counter already exists.", 0) end
    local count = 0
    for _ in pairs(files) do count = count + 1 end
    if count >= 16 then error("Limit of 16 counters. Destroy one or reset.", 0) end
    self:write_value(value)
    emit("Counter '" .. self.name .. "' created with value " .. value)
end

function Counter:open_existing()
    if not self:read_value() then error("Counter doesn't exist.", 0) end
end

-- This private table has one synchronous caller and no file descriptors.
function Counter:lock_file() end
function Counter:unlock_file() end
function Counter:close() end

function Counter:destroy()
    local count = self:read_value() and 1 or 0
    files[self.name] = nil
    warn("'" .. self.name .. "' counters destroyed:")
    return count
end

local run = install(Counter, emit, warn, exit)
local function execute(args)
    if args[1] == "list" then
        local names = {}
        for name in pairs(files) do names[#names + 1] = name end
        table.sort(names)
        for _, name in ipairs(names) do emit(name .. "\t" .. files[name]) end
    else
        run(args)
    end
end

-- Fengari passes the JavaScript receiver as the first argument.
files = {done = 0}
return function(_, ...)
    local args = {...}
    if args[1] == nil then
        files = {done = 0}
        return 0, "", ""
    end
    stdout, stderr, status = {}, "", 0
    local ok, err = pcall(execute, args)
    if not ok and err ~= stopped then
        status = 1
        warn(tostring(err):gsub("^.-:%d+: ", ""))
    end
    return status, table.concat(stdout, "\n"), stderr
end
