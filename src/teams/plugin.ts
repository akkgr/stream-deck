import streamDeck from "@elgato/streamdeck";
import { TeamsCallControlAction } from "./actions/call-control";
import { TeamsFocusAction } from "./actions/focus";
import { TeamsNavigateAction } from "./actions/navigate";
import { TeamsNextMeetingAction } from "./actions/next-meeting";
import { TeamsSetStatusAction } from "./actions/set-status";

streamDeck.logger.setLevel("info");
streamDeck.settings.useLegacySettingsBehavior = true;

streamDeck.actions.registerAction(new TeamsFocusAction());
streamDeck.actions.registerAction(new TeamsCallControlAction());
streamDeck.actions.registerAction(new TeamsNavigateAction());
streamDeck.actions.registerAction(new TeamsSetStatusAction());
streamDeck.actions.registerAction(new TeamsNextMeetingAction());

streamDeck.connect();
