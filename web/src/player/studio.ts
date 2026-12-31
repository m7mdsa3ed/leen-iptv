/** Player studio (Settings > Playback): the parts of the player a viewer can hide, its button sizes and progress bar colours.
 *  The TV app has the same ids and synced keys (playerHide, playerSize, playerBar); absent or empty = default. */
export const PLAYER_PARTS = ["back10", "fwd10", "prevEp", "nextEp", "speed", "episodes", "av", "playback", "info", "pausedInfo", "nextUp", "skip"] as const
export type PlayerPart = (typeof PLAYER_PARTS)[number]
export const PLAYER_SIZES = ["small", "normal", "large"] as const
export const PLAYER_BARS = ["red", "ivory"] as const
