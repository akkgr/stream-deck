import streamDeck from "@elgato/streamdeck";
import { SlackDndAction } from "./actions/dnd";
import { SlackFocusAction } from "./actions/focus";
import { SlackOpenAction } from "./actions/open";
import { SlackPresenceAction } from "./actions/presence";
import { SlackStatusAction } from "./actions/status";

streamDeck.logger.setLevel("info");
streamDeck.settings.useLegacySettingsBehavior = true;

streamDeck.actions.registerAction(new SlackFocusAction());
streamDeck.actions.registerAction(new SlackStatusAction());
streamDeck.actions.registerAction(new SlackDndAction());
streamDeck.actions.registerAction(new SlackPresenceAction());
streamDeck.actions.registerAction(new SlackOpenAction());

streamDeck.connect();
