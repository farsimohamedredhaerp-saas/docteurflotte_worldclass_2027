-- =============================================================================
-- FICHIER : scripts/lua/rule_t04_idle_state.lua
-- REGLE   : RULE_T04_IDLE_WASTE (Ralenti Prolongé Injustifié > 20 min sans PTO)
-- CONTRAT : AGENTS.md v4.0 §8.6 & MASTER_SPEC.md v3.0 §6
-- SOUVERAINETÉ : Évaluation atomique Redis L1 (TTL 2h), event-time déterministe
-- CORRECTIF V3.1 : Correction du bug state_entered_timestamp sur IDLE_ACCUMULATING
-- =============================================================================

local key = KEYS[1]
local event_time = tonumber(ARGV[1])        -- device_timestamp (ms)
local speed = tonumber(ARGV[2])             -- km/h
local rpm = tonumber(ARGV[3])               -- engine rpm
local pto_engaged = ARGV[4] == 'true'       -- boolean
local max_idle_duration_sec = tonumber(ARGV[5]) or 1200 -- 20 min = 1200 s

-- 1. Récupération de l'état actuel
local current_state = redis.call('HGET', key, 'current_state')
local state_entered_timestamp = tonumber(redis.call('HGET', key, 'state_entered_timestamp') or 0)
local last_event_timestamp = tonumber(redis.call('HGET', key, 'last_event_timestamp') or 0)
local consecutive_violations = tonumber(redis.call('HGET', key, 'consecutive_violations') or 0)

-- Out-of-order packet rejection (watermark check)
if last_event_timestamp > 0 and event_time < last_event_timestamp then
    return cjson.encode({
        status = 'REJECTED_OUT_OF_ORDER',
        current_state = current_state or 'STOPPED',
        alert = false
    })
end

-- 2. Définition des conditions physiques J1939
local is_engine_running = rpm and rpm > 400
local is_vehicle_stopped = speed and speed < 3.0
local is_idle_candidate = is_engine_running and is_vehicle_stopped

-- 3. Machine à états formelle
local next_state = current_state or 'STOPPED'
local alert_triggered = false
local violation_duration_sec = 0

if not is_engine_running then
    -- Moteur arrêté
    next_state = 'STOPPED'
    redis.call('HMSET', key,
        'current_state', 'STOPPED',
        'state_entered_timestamp', event_time,
        'last_event_timestamp', event_time,
        'consecutive_violations', 0
    )
elseif pto_engaged then
    -- Prise de force active (bétonnière, grue, frigo) = ralenti légitime
    next_state = 'IDLE_LEGITIMATE_PTO'
    redis.call('HMSET', key,
        'current_state', 'IDLE_LEGITIMATE_PTO',
        'state_entered_timestamp', event_time,
        'last_event_timestamp', event_time,
        'consecutive_violations', 0
    )
elseif not is_idle_candidate then
    -- En roulage
    next_state = 'RUNNING'
    redis.call('HMSET', key,
        'current_state', 'RUNNING',
        'state_entered_timestamp', event_time,
        'last_event_timestamp', event_time,
        'consecutive_violations', 0
    )
else
    -- Condition ralenti candidat (rpm > 400, speed < 3 km/h, sans PTO)
    if current_state == 'RUNNING' or current_state == 'STOPPED' or current_state == 'IDLE_LEGITIMATE_PTO' or not current_state then
        next_state = 'IDLE_CANDIDATE'
        redis.call('HMSET', key,
            'current_state', 'IDLE_CANDIDATE',
            'state_entered_timestamp', event_time,
            'last_event_timestamp', event_time,
            'consecutive_violations', 0
        )
    elseif current_state == 'IDLE_CANDIDATE' then
        -- CORRECTIF BLOQUANT V3.1 : Transition vers IDLE_ACCUMULATING
        -- DOIT mettre à jour 'state_entered_timestamp' = event_time pour caler le début réel de la session !
        next_state = 'IDLE_ACCUMULATING'
        redis.call('HMSET', key,
            'current_state', 'IDLE_ACCUMULATING',
            'state_entered_timestamp', state_entered_timestamp > 0 and state_entered_timestamp or event_time,
            'last_event_timestamp', event_time,
            'consecutive_violations', 0
        )
    elseif current_state == 'IDLE_ACCUMULATING' or current_state == 'IDLE_CRITICAL_ALERT' then
        -- Accumulation de durée de ralenti continue
        local effective_start = state_entered_timestamp > 0 and state_entered_timestamp or event_time
        violation_duration_sec = math.floor((event_time - effective_start) / 1000)

        if violation_duration_sec >= max_idle_duration_sec then
            -- Double confirmation anti-parasite (Packet N et N+1)
            consecutive_violations = consecutive_violations + 1
            if consecutive_violations >= 2 then
                next_state = 'IDLE_CRITICAL_ALERT'
                alert_triggered = true
            else
                next_state = 'IDLE_ACCUMULATING'
            end
        else
            next_state = 'IDLE_ACCUMULATING'
            consecutive_violations = 0
        end

        redis.call('HMSET', key,
            'current_state', next_state,
            'last_event_timestamp', event_time,
            'consecutive_violations', consecutive_violations
        )
    end
end

-- TTL 2h glissant (7200 s)
redis.call('EXPIRE', key, 7200)

return cjson.encode({
    status = 'OK',
    current_state = next_state,
    duration_sec = violation_duration_sec,
    alert = alert_triggered,
    consecutive_violations = consecutive_violations
})

