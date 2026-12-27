import redisClient from "../config/caching.js";

export const cache = {
    get: async (key) => {
        try {
            const value = await redisClient.get(key);
            return value ? JSON.parse(value) : null;
        } catch (error) {
            console.log("Cache GET:", error.message);
            return null;
        }
    },

    set: async (key, value, ttl = 600) => {
        try {
            await redisClient.set(key, JSON.stringify(value), { EX: ttl });
        } catch (error) {
            console.error("Cache SET:", error.message);
        }
    },

    del: async (...keys) => {
        try {
            if(keys.length) await redisClient.del(keys);
        } catch (error) {
            console.error("Cache Delete:", error.message);
        }
    }
}
