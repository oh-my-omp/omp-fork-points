local OPEN = "<!-- fork -->"
local CLOSE = "<!-- /fork -->"
local RELAY = "omp-fork-points.relay"
local POLL_MS = 1000
local LIVE_BLOCKS = 4
local MAX_NODES = 5000
local TEXTS = {
	en = { badge = "Fork", title = "Fork at this reply and start on this" },
	zh = { badge = "分叉", title = "从这条回复分叉并开始做这件事" },
}

type Item = { from: number, to: number }
type Reply = { node: string, items: { Item } }
type Watch = { surface: string, settled: { [string]: { Reply } }, drawn: { [string]: string }, replies: { Reply } }

local watched: { [number]: Watch } = {}

local function find(node: TspNode?, test: (TspNode) -> boolean): TspNode?
	if node == nil then
		return nil
	end
	if test(node) then
		return node
	end
	for _, child in node.c or {} do
		local found = find(child, test)
		if found ~= nil then
			return found
		end
	end
	return nil
end

local function itemsIn(source: string): { Item }
	local trimmed = string.match(source, "^(.-)%s*$") or source
	if string.sub(trimmed, -#CLOSE) ~= CLOSE then
		return {}
	end
	local start: number? = nil
	local at = 1
	while true do
		local first, last = string.find(trimmed, OPEN, at, true)
		if first == nil or last == nil then
			break
		end
		start = last + 1
		at = last + 1
	end
	if start == nil then
		return {}
	end
	local stop = #trimmed - #CLOSE
	local items: { Item } = {}
	local line = start
	while line <= stop do
		local newline = string.find(trimmed, "\n", line, true)
		local finish = if newline ~= nil and newline <= stop then newline - 1 else stop
		local text = string.sub(trimmed, line, finish)
		local content = string.match(text, "^%s*(.-)%s*$") or ""
		if content ~= "" then
			local tail = finish - #(string.match(text, "%s*$") or "")
			local marker = string.match(text, "^[-*+]%s+")
			if marker ~= nil then
				table.insert(items, { from = line - 1 + #marker, to = tail })
			elseif #items > 0 then
				items[#items].to = tail
			elseif string.match(text, "^[-*+]%s*$") == nil then
				return {}
			end
		end
		line = finish + 2
	end
	return items
end

local function lastCharacter(source: string, item: Item): number
	local text = string.sub(source, item.from + 1, item.to)
	local link = string.match(text, "^.*%[.-()%]%([^()]*%)[`*_~]*$")
	local visible = if type(link) == "number" then string.sub(text, 1, link - 1) else text
	visible = string.match(visible, "^(.-)[`*_~]*$") or visible
	local start = string.find(visible, "[^\128-\191][\128-\191]*$")
	return item.from + (start or 1) - 1
end

local function repliesIn(block: TspNode?): { Reply }
	local replies: { Reply } = {}
	find(block, function(node)
		local p = node.p
		if node.k == "md" and p ~= nil and type(p.text) == "string" and p.stream ~= true then
			local items = itemsIn(p.text)
			for _, item in items do
				item.from = lastCharacter(p.text, item)
			end
			if #items > 0 then
				table.insert(replies, { node = node.id, items = items })
			end
		end
		return false
	end)
	return replies
end

local function relayIn(cx: WindowCx, pane: number, dock: TspNode?): TspNode?
	if dock == nil then
		return nil
	end
	local tree = cx.session:surface(pane, { root = dock.id, nodes = MAX_NODES })
	if type(tree) ~= "table" then
		return nil
	end
	local function isRelay(node: TspNode): boolean
		return node.p ~= nil and node.p.role == RELAY
	end
	return find(tree.dock, isRelay) or find(tree.main, isRelay)
end

local function sync(cx: WindowCx, pane: number)
	local top = cx.session:surface(pane, { depth = 1, nodes = MAX_NODES })
	if type(top) ~= "table" or top.main == nil then
		return
	end
	local relay = relayIn(cx, pane, top.dock)
	if relay == nil then
		if watched[pane] ~= nil then
			cx.session:unannotate(pane)
			watched[pane] = nil
		end
		return
	end
	local texts = if relay.p ~= nil and relay.p.title == "zh" then TEXTS.zh else TEXTS.en
	local watch = watched[pane]
	if watch == nil or watch.surface ~= top.surface.id then
		cx.session:unannotate(pane)
		watch = { surface = top.surface.id, settled = {}, drawn = {}, replies = {} }
		watched[pane] = watch
	end

	local blocks = top.main.c or {}
	local settled: { [string]: { Reply } } = {}
	local replies: { Reply } = {}
	for index, block in blocks do
		local found = watch.settled[block.id]
		if found == nil then
			local tree = cx.session:surface(pane, { root = block.id, nodes = MAX_NODES })
			found = if type(tree) == "table" then repliesIn(tree.main) else {}
		end
		if index <= #blocks - LIVE_BLOCKS then
			settled[block.id] = found
		end
		for _, reply in found do
			table.insert(replies, reply)
		end
	end
	watch.settled = settled
	watch.replies = replies

	local drawn: { [string]: string } = {}
	for _, reply in replies do
		for index, item in reply.items do
			local id = `{reply.node}#{index - 1}`
			local key = `{item.from}:{item.to}:{texts.badge}`
			drawn[id] = key
			if watch.drawn[id] ~= key then
				cx.session:annotate(pane, {
					id = id,
					ranges = { { node = reply.node, from = item.from, to = item.to, of = "source" } },
					look = "underline",
					tone = "neutral",
					muted = true,
					badge = texts.badge,
					title = texts.title,
				})
			end
		end
	end
	for id in watch.drawn do
		if drawn[id] == nil then
			cx.session:unannotate(pane, id)
		end
	end
	watch.drawn = drawn
end

local function tick(cx: WindowCx?)
	if cx ~= nil then
		for _, agent in cx.agents:list() do
			if cx.session:pane(agent.pane) ~= nil then
				sync(cx, agent.pane)
			end
		end
	end
	tern.timer(POLL_MS, tick)
end

tern.timer(POLL_MS, tick)

tern.on("pane_closed", function(ev: { pane: number }, _cx: WindowCx)
	watched[ev.pane] = nil
end)

tern.on("annotation", function(ev: { pane: number, id: string, act: string }, cx: WindowCx)
	if ev.act ~= "click" then
		return true
	end
	sync(cx, ev.pane)
	local watch = watched[ev.pane]
	local top = cx.session:surface(ev.pane, { depth = 1, nodes = MAX_NODES })
	if watch == nil or type(top) ~= "table" then
		return true
	end
	local relay = relayIn(cx, ev.pane, top.dock)
	if relay == nil then
		return true
	end
	for position, reply in watch.replies do
		for index in reply.items do
			if ev.id == `{reply.node}#{index - 1}` then
				local act = `fork:{#watch.replies - position}:{index - 1}`
				cx.session:event(ev.pane, { ev = "action", sf = top.surface.id, id = relay.id, act = act })
				return true
			end
		end
	end
	return true
end)
