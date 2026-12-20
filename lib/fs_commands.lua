-- Install the same operations on the native and in-memory storage adapters.
-- Each adapter supplies the counter methods for storage, locking and lifetime.
return function(FsCounter, print, warn, exit)
    function FsCounter:get()
        self:open_existing()
        self:lock_file()
        local value = self:read_value()
        self:unlock_file()
        self:close()
        return value
    end

    function FsCounter:inc()
        self:open_existing()
        self:lock_file()
        local current = self:read_value()
        local new_value = current + 1
        self:write_value(new_value)
        self:unlock_file()
        self:close()
        return new_value
    end

    function FsCounter:dec()
        self:open_existing()
        self:lock_file()
        local current = self:read_value()
        local new_value = current - 1
        self:write_value(new_value)
        self:unlock_file()
        self:close()
        return new_value
    end

    function FsCounter:set(value)
        self:open_existing()
        self:lock_file()
        self:write_value(value)
        self:unlock_file()
        self:close()
        return value
    end

    local function show_help()
        print([[
fs-counter - Filesystem-based atomic counter using file locking

Usage: fs-counter <action> <key> [value]

Actions:
  create <key> [initial_value]  Create counter with optional initial value (default: 0)
  inc <key>                     Increment counter atomically, return new value
  dec <key>                     Decrement counter atomically, return new value
  set <key> <value>             Set counter to specific value
  get <key>                     Get current counter value
  destroy <key>                 Destroy counter
  list                          List all existing counters

Options:
  -h, --help                    Show this help message
  --test                        Run tests
  --about                       Show detailed information

Examples:
  fs-counter create mycounter 10
  fs-counter inc mycounter
  fs-counter get mycounter
  fs-counter destroy mycounter
]])
    end

    local function print_about()
        print("Atomic counter using filesystem-based locking")
    end

    return function(args)
        local action = args[1]
        local key = args[2]
        local value = args[3]

        if not action or action == "--help" or action == "-h" then
            show_help()

        elseif action == "--about" then
            print_about()

        elseif action == "create" then
            if not key then
                warn("Usage: fs-counter create <key> [initial_value]\n")
                exit(2)
            end
            local initial_value = tonumber(value) or 0
            local counter = FsCounter:new(key)
            counter:create(initial_value)

        elseif action == "inc" then
            if not key then
                warn("Usage: fs-counter inc <key>\n")
                exit(2)
            end
            local counter = FsCounter:new(key)
            local new_value = counter:inc()
            print(new_value)

        elseif action == "dec" then
            if not key then
                warn("Usage: fs-counter dec <key>\n")
                exit(2)
            end
            local counter = FsCounter:new(key)
            local new_value = counter:dec()
            print(new_value)

        elseif action == "set" then
            if not key or not value then
                warn("Usage: fs-counter set <key> <value>\n")
                exit(2)
            end
            local num_value = tonumber(value)
            if not num_value then
                error("Value must be a number")
            end
            local counter = FsCounter:new(key)
            counter:set(num_value)
            print(num_value)

        elseif action == "get" then
            if not key then
                warn("Usage: fs-counter get <key>\n")
                exit(2)
            end
            local counter = FsCounter:new(key)
            local current_value = counter:get()
            print(current_value)

        elseif action == "destroy" then
            if not key then
                warn("Usage: fs-counter destroy <key> [--force|-f]\n")
                exit(2)
            end

            -- Check for --force flag
            local force = false
            if value == "--force" or value == "-f" then
                force = true
            end

            local counter = FsCounter:new(key)
            local destroyed_count = counter:destroy(force)
            print(destroyed_count)

            -- Exit with code 1 if no counters were destroyed and not forced
            if destroyed_count == 0 and not force then
                exit(1)
            end

        else
            warn("Unknown action: " .. action .. ". Use -h for help.\n")
            exit(2)
        end
    end
end
