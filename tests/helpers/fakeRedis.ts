/**
 * Redis em memória para testes, com a mesma API HTTP `/pipeline` do Upstash.
 * `EVAL` executa o script Lua REAL do código (via fengari), sem reescrevê-lo em JavaScript.
 */
import fengari from 'fengari';

const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;

type LuaValue = string | number | boolean | null | LuaValue[] | { [key: string]: LuaValue };
type LuaState = unknown;

function push(L: LuaState, value: LuaValue | undefined): void {
  if (value === null || value === undefined) {
    lua.lua_pushnil(L);
  } else if (typeof value === 'boolean') {
    lua.lua_pushboolean(L, value);
  } else if (typeof value === 'number') {
    if (Number.isInteger(value) && Math.abs(value) < 2 ** 31) lua.lua_pushinteger(L, value);
    else lua.lua_pushnumber(L, value);
  } else if (typeof value === 'string') {
    lua.lua_pushstring(L, to_luastring(value));
  } else if (Array.isArray(value)) {
    lua.lua_newtable(L);
    value.forEach((entry, index) => {
      push(L, entry);
      lua.lua_rawseti(L, -2, index + 1);
    });
  } else {
    lua.lua_newtable(L);
    for (const [key, entry] of Object.entries(value)) {
      lua.lua_pushstring(L, to_luastring(key));
      push(L, entry);
      lua.lua_rawset(L, -3);
    }
  }
}

function read(L: LuaState, index: number): LuaValue {
  const at = lua.lua_absindex(L, index);
  switch (lua.lua_type(L, at)) {
    case lua.LUA_TBOOLEAN:
      return Boolean(lua.lua_toboolean(L, at));
    case lua.LUA_TNUMBER:
      return lua.lua_tonumber(L, at);
    case lua.LUA_TSTRING:
      return to_jsstring(lua.lua_tostring(L, at));
    case lua.LUA_TTABLE: {
      const length = lua.lua_rawlen(L, at);
      if (length > 0) {
        const list: LuaValue[] = [];
        for (let i = 1; i <= length; i += 1) {
          lua.lua_rawgeti(L, at, i);
          list.push(read(L, -1));
          lua.lua_pop(L, 1);
        }
        return list;
      }
      const object: { [key: string]: LuaValue } = {};
      lua.lua_pushnil(L);
      while (lua.lua_next(L, at) !== 0) {
        object[String(read(L, -2))] = read(L, -1);
        lua.lua_pop(L, 1);
      }
      return object;
    }
    default:
      return null;
  }
}

export interface FakeRedis {
  fetch: typeof fetch;
  kv: Map<string, string>;
  zsets: Map<string, Map<string, number>>;
  lists: Map<string, string[]>;
  commands: string[];
  /** Faz falhar os comandos que o teste escolher, como numa queda do Redis. */
  failWhen: (predicate: ((command: string[]) => boolean) | null) => void;
}

export function createFakeRedis(baseUrl = 'https://fake-redis.local'): FakeRedis {
  const kv = new Map<string, string>();
  const zsets = new Map<string, Map<string, number>>();
  const lists = new Map<string, string[]>();
  const commands: string[] = [];
  let shouldFail: ((command: string[]) => boolean) | null = null;

  const zset = (key: string): Map<string, number> => {
    const existing = zsets.get(key);
    if (existing) return existing;
    const created = new Map<string, number>();
    zsets.set(key, created);
    return created;
  };
  const list = (key: string): string[] => {
    const existing = lists.get(key);
    if (existing) return existing;
    const created: string[] = [];
    lists.set(key, created);
    return created;
  };
  const range = <T>(items: T[], start: number, stop: number): T[] =>
    items.slice(
      start < 0 ? Math.max(0, items.length + start) : start,
      (stop < 0 ? items.length + stop : stop) + 1,
    );

  function evalLua(script: string, args: string[]): LuaValue {
    const keyCount = Number(args[0]);
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);

    const register = (table: string, name: string, fn: (state: LuaState) => LuaValue): void => {
      lua.lua_getglobal(L, to_luastring(table));
      if (lua.lua_isnil(L, -1)) {
        lua.lua_pop(L, 1);
        lua.lua_newtable(L);
        lua.lua_pushvalue(L, -1);
        lua.lua_setglobal(L, to_luastring(table));
      }
      lua.lua_pushcfunction(L, (state: LuaState) => {
        push(state, fn(state));
        return 1;
      });
      lua.lua_setfield(L, -2, to_luastring(name));
      lua.lua_pop(L, 1);
    };

    register('cjson', 'decode', (state) => JSON.parse(String(read(state, 1))) as LuaValue);
    register('cjson', 'encode', (state) => JSON.stringify(read(state, 1)));
    register('redis', 'call', (state) => {
      const parts: string[] = [];
      for (let i = 1; i <= lua.lua_gettop(state); i += 1) parts.push(String(read(state, i)));
      const reply = run(parts);
      return reply === null ? false : reply; // o Redis entrega nil como false ao Lua
    });

    push(L, args.slice(1, 1 + keyCount));
    lua.lua_setglobal(L, to_luastring('KEYS'));
    push(L, args.slice(1 + keyCount));
    lua.lua_setglobal(L, to_luastring('ARGV'));

    if (lauxlib.luaL_dostring(L, to_luastring(script)) !== lua.LUA_OK) {
      throw new Error(`Erro no script Lua: ${String(read(L, -1))}`);
    }
    return read(L, -1);
  }

  function run(command: string[]): LuaValue {
    const [name, ...args] = command;
    const op = name.toUpperCase();
    commands.push(op);
    switch (op) {
      case 'GET':
        return kv.get(args[0]) ?? null;
      case 'SET':
        if (args.slice(2).includes('NX') && kv.has(args[0])) return null;
        kv.set(args[0], args[1]);
        return 'OK';
      case 'DEL': {
        let removed = 0;
        for (const key of args) removed += Number(kv.delete(key));
        return removed;
      }
      case 'INCR': {
        const next = Number(kv.get(args[0]) ?? 0) + 1;
        kv.set(args[0], String(next));
        return next;
      }
      case 'EXPIRE':
      case 'PEXPIRE':
        return 1;
      case 'TTL':
      case 'PTTL':
        return -1;
      case 'MGET':
        return args.map((key) => kv.get(key) ?? null);
      case 'ZADD': {
        const members = args.slice(1).filter((part) => part !== 'NX');
        for (let i = 0; i < members.length; i += 2) {
          if (args.includes('NX') && zset(args[0]).has(members[i + 1])) continue;
          zset(args[0]).set(members[i + 1], Number(members[i]));
        }
        return 1;
      }
      case 'ZREM':
        return Number(zset(args[0]).delete(args[1]));
      case 'ZCARD':
        return zset(args[0]).size;
      case 'ZREVRANGE':
        return range(
          [...zset(args[0])].sort((a, b) => b[1] - a[1]).map(([member]) => member),
          Number(args[1]),
          Number(args[2]),
        );
      case 'ZRANGEBYSCORE': {
        const max = args[2] === '+inf' ? Infinity : Number(args[2]);
        const min = args[1] === '-inf' ? -Infinity : Number(args[1]);
        return [...zset(args[0])]
          .filter(([, score]) => score >= min && score <= max)
          .sort((a, b) => a[1] - b[1])
          .map(([member]) => member);
      }
      case 'SCAN': {
        const pattern = args[args.indexOf('MATCH') + 1] ?? '*';
        const prefix = pattern.replace(/\*$/, '');
        // Como no Redis, COUNT limita as chaves visitadas, não as encontradas.
        const start = Number(args[0]);
        const end = start + Number(args[args.indexOf('COUNT') + 1] ?? 10);
        const keys = [...kv.keys()];
        return [
          end < keys.length ? String(end) : '0',
          keys.slice(start, end).filter((key) => key.startsWith(prefix)),
        ];
      }
      case 'RPUSH':
        list(args[0]).push(...args.slice(1));
        return list(args[0]).length;
      case 'LPUSH':
        list(args[0]).unshift(...args.slice(1).reverse());
        return list(args[0]).length;
      case 'LRANGE':
        return range(list(args[0]), Number(args[1]), Number(args[2]));
      case 'LTRIM':
        lists.set(args[0], range(list(args[0]), Number(args[1]), Number(args[2])));
        return 'OK';
      case 'EVAL':
        return evalLua(args[0], args.slice(1));
      default:
        throw new Error(`Comando não suportado no Redis de teste: ${op}`);
    }
  }

  const fakeFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    if (!url.startsWith(baseUrl)) throw new Error(`Chamada externa inesperada: ${url}`);
    const batch = (JSON.parse(String(init?.body)) as Array<Array<string | number>>).map((command) =>
      command.map(String),
    );
    if (shouldFail && batch.some(shouldFail)) return new Response('indisponível', { status: 500 });
    return new Response(JSON.stringify(batch.map((command) => ({ result: run(command) }))), {
      status: 200,
    });
  };

  return {
    fetch: fakeFetch as typeof fetch,
    kv,
    zsets,
    lists,
    commands,
    failWhen: (predicate) => {
      shouldFail = predicate;
    },
  };
}
