import { createContext } from "react";
import type { LayerVisibilityState } from "./StrataNavigator";

/**
 * Which glass layers are on, for the glass sheets on the architecture map. A context, not a prop
 * of the map: turning a glass layer on or off then re-renders the sheets alone, never every card
 * and arrow of the map (that cost a dropped frame per toggle).
 */
export const LayerVisibilityContext = createContext<LayerVisibilityState | null>(null);
