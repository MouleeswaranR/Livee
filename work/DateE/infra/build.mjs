import { rolldown } from 'rolldown'
const bundle = await rolldown({ input: 'server/main.ts', transform: { target: 'es2015' } })
await bundle.write({
  format: 'iife', name: 'DateE', file: '.local/modules/index.js',
  // Nakama resolves handlers by their global function names on each VM.
  footer: `function PlazaRpc(ctx, logger, nk, payload) { return DateE.handle(ctx, logger, nk, payload); }
function GardenRpc(ctx, logger, nk, payload) { return DateE.garden(ctx, logger, nk, payload); }
function IssueRpc(ctx, logger, nk, payload) { return DateE.issue(ctx, logger, nk, payload); }
function ResidentRpc(ctx, logger, nk, payload) { return DateE.resident(ctx, logger, nk, payload); }
function AccessRpc(ctx, logger, nk, payload) { return DateE.access(ctx, logger, nk, payload); }
function OperatorRpc(ctx, logger, nk, payload) { return DateE.operator(ctx, logger, nk, payload); }
function AuthDeviceHook(ctx, logger, nk, data) { return DateE.authDevice(ctx, logger, nk, data); }
function AuthEmailHook(ctx, logger, nk, data) { return DateE.authEmail(ctx, logger, nk, data); }
function AuthGoogleHook(ctx, logger, nk, data) { return DateE.authGoogle(ctx, logger, nk, data); }
function AuthCustomHook(ctx, logger, nk, data) { return DateE.authCustom(ctx, logger, nk, data); }
function CafeRpc(ctx, logger, nk, payload) { return DateE.cafe(ctx, logger, nk, payload); }
function CityPresenceRpc(ctx, logger, nk, payload) { return DateE.cityPresenceRpc(ctx, logger, nk, payload); }
function PremiumPlaceRpc(ctx, logger, nk, payload) { return DateE.premiumPlaceRpc(ctx, logger, nk, payload); }
function LifeRpc(ctx, logger, nk, payload) { return DateE.life(ctx, logger, nk, payload); }
function RelRpc(ctx, logger, nk, payload) { return DateE.relationship(ctx, logger, nk, payload); }
function Home8Rpc(ctx, logger, nk, payload) { return DateE.sharedHome(ctx, logger, nk, payload); }
function FamilyRpc(ctx, logger, nk, payload) { return DateE.family(ctx, logger, nk, payload); }
function MemRpc(ctx, logger, nk, payload) { return DateE.memories(ctx, logger, nk, payload); }
function WorldRpc(ctx, logger, nk, payload) { return DateE.world(ctx, logger, nk, payload); }
function EconomyRpc(ctx, logger, nk, payload) { return DateE.economy(ctx, logger, nk, payload); }
function Pilot14Rpc(ctx, logger, nk, payload) { return DateE.pilot14(ctx, logger, nk, payload); }
function CafeInit(ctx, logger, nk, params) { return DateE.cafeMatch.matchInit(ctx, logger, nk, params); }
function CafeJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata) { return DateE.cafeMatch.matchJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata); }
function CafeJoin(ctx, logger, nk, dispatcher, tick, state, presences) { return DateE.cafeMatch.matchJoin(ctx, logger, nk, dispatcher, tick, state, presences); }
function CafeLeave(ctx, logger, nk, dispatcher, tick, state, presences) { return DateE.cafeMatch.matchLeave(ctx, logger, nk, dispatcher, tick, state, presences); }
function CafeLoop(ctx, logger, nk, dispatcher, tick, state, messages) { return DateE.cafeMatch.matchLoop(ctx, logger, nk, dispatcher, tick, state, messages); }
function CafeTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds) { return DateE.cafeMatch.matchTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds); }
function CafeSignal(ctx, logger, nk, dispatcher, tick, state, data) { return DateE.cafeMatch.matchSignal(ctx, logger, nk, dispatcher, tick, state, data); }
function CityInit(ctx, logger, nk, params) { return DateE.cityMatch.matchInit(ctx, logger, nk, params); }
function CityJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata) { return DateE.cityMatch.matchJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata); }
function CityJoin(ctx, logger, nk, dispatcher, tick, state, presences) { return DateE.cityMatch.matchJoin(ctx, logger, nk, dispatcher, tick, state, presences); }
function CityLeave(ctx, logger, nk, dispatcher, tick, state, presences) { return DateE.cityMatch.matchLeave(ctx, logger, nk, dispatcher, tick, state, presences); }
function CityLoop(ctx, logger, nk, dispatcher, tick, state, messages) { return DateE.cityMatch.matchLoop(ctx, logger, nk, dispatcher, tick, state, messages); }
function CityTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds) { return DateE.cityMatch.matchTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds); }
function CitySignal(ctx, logger, nk, dispatcher, tick, state, data) { return DateE.cityMatch.matchSignal(ctx, logger, nk, dispatcher, tick, state, data); }
function PremiumPlaceInit(ctx, logger, nk, params) { return DateE.premiumPlaceMatch.matchInit(ctx, logger, nk, params); }
function PremiumPlaceJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata) { return DateE.premiumPlaceMatch.matchJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata); }
function PremiumPlaceJoin(ctx, logger, nk, dispatcher, tick, state, presences) { return DateE.premiumPlaceMatch.matchJoin(ctx, logger, nk, dispatcher, tick, state, presences); }
function PremiumPlaceLeave(ctx, logger, nk, dispatcher, tick, state, presences) { return DateE.premiumPlaceMatch.matchLeave(ctx, logger, nk, dispatcher, tick, state, presences); }
function PremiumPlaceLoop(ctx, logger, nk, dispatcher, tick, state, messages) { return DateE.premiumPlaceMatch.matchLoop(ctx, logger, nk, dispatcher, tick, state, messages); }
function PremiumPlaceTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds) { return DateE.premiumPlaceMatch.matchTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds); }
function PremiumPlaceSignal(ctx, logger, nk, dispatcher, tick, state, data) { return DateE.premiumPlaceMatch.matchSignal(ctx, logger, nk, dispatcher, tick, state, data); }
function MatchJoinGuard(ctx, logger, nk, envelope) {
  if (!envelope || !envelope.matchJoin || !envelope.matchJoin.matchId || envelope.matchJoin.token) {
    throw { code: 7, message: "Use the private DateE interface." };
  }
  return envelope;
}
function DisabledRoute() { throw {code:7,message:"Use the private DateE interface."}; }
function InitModule(ctx, logger, nk, initializer) {
  initializer.registerBeforeAuthenticateDevice(AuthDeviceHook);
  initializer.registerBeforeAuthenticateEmail(AuthEmailHook);
  initializer.registerBeforeAuthenticateGoogle(AuthGoogleHook);
  initializer.registerBeforeAuthenticateCustom(AuthCustomHook);
  initializer.registerRpc("resident_v2", ResidentRpc);
  initializer.registerRpc("access_v2", AccessRpc);
  initializer.registerRpc("operator_v2", OperatorRpc);
  initializer.registerRpc("cafe_v3", CafeRpc);
  initializer.registerRpc("city_v1", CityPresenceRpc);
  initializer.registerRpc("premium_place_v1", PremiumPlaceRpc);
  initializer.registerRpc("life_v6", LifeRpc);
  initializer.registerRpc("rel_v7", RelRpc);
  initializer.registerRpc("home8_v8", Home8Rpc);
  initializer.registerRpc("family_v9", FamilyRpc);
  initializer.registerRpc("mem_v10", MemRpc);
  initializer.registerRpc("world_v11", WorldRpc);
  initializer.registerRpc("economy_v12", EconomyRpc);
  initializer.registerRpc("pilot14_v14", Pilot14Rpc);
  initializer.registerMatch("cafe_v3", {
    matchInit: CafeInit,
    matchJoinAttempt: CafeJoinAttempt,
    matchJoin: CafeJoin,
    matchLeave: CafeLeave,
    matchLoop: CafeLoop,
    matchTerminate: CafeTerminate,
    matchSignal: CafeSignal
  });
  initializer.registerMatch("city_v1", {
    matchInit: CityInit,
    matchJoinAttempt: CityJoinAttempt,
    matchJoin: CityJoin,
    matchLeave: CityLeave,
    matchLoop: CityLoop,
    matchTerminate: CityTerminate,
    matchSignal: CitySignal
  });
  initializer.registerMatch("premium_place_v1", {
    matchInit: PremiumPlaceInit,
    matchJoinAttempt: PremiumPlaceJoinAttempt,
    matchJoin: PremiumPlaceJoin,
    matchLeave: PremiumPlaceLeave,
    matchLoop: PremiumPlaceLoop,
    matchTerminate: PremiumPlaceTerminate,
    matchSignal: PremiumPlaceSignal
  });
  initializer.registerBeforeGetUsers(DisabledRoute);
  initializer.registerBeforeDeleteAccount(DisabledRoute);
  initializer.registerBeforeAddFriends(DisabledRoute);
  initializer.registerBeforeListFriends(DisabledRoute);
  initializer.registerBeforeJoinGroup(DisabledRoute);
  initializer.registerBeforeCreateGroup(DisabledRoute);
  initializer.registerBeforeListChannelMessages(DisabledRoute);
  initializer.registerRtBefore("ChannelJoin",DisabledRoute);
  initializer.registerRtBefore("ChannelMessageSend",DisabledRoute);
  initializer.registerRtBefore("StatusFollow",DisabledRoute);
  initializer.registerRtBefore("StatusUpdate",DisabledRoute);
  initializer.registerRtBefore("MatchCreate",DisabledRoute);
  initializer.registerRtBefore("MatchJoin",MatchJoinGuard);
  initializer.registerRtBefore("MatchmakerAdd",DisabledRoute);
  initializer.registerRtBefore("PartyCreate",DisabledRoute);
  initializer.registerRtBefore("PartyJoin",DisabledRoute);
  initializer.registerRpc("plaza_v1", PlazaRpc);
  initializer.registerRpc("garden_v1", GardenRpc);
  initializer.registerRpc("issue_v1", IssueRpc);
}`
})
await bundle.close()
