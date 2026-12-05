import streamDeck from "@elgato/streamdeck";
import { OutlookFocusAction } from "./actions/focus";
import { OutlookNewMailAction } from "./actions/new-mail";
import { OutlookNewMeetingAction } from "./actions/new-meeting";
import { OutlookNextMeetingAction } from "./actions/next-meeting";
import { OutlookSwitchViewAction } from "./actions/switch-view";

streamDeck.logger.setLevel("info");
streamDeck.settings.useLegacySettingsBehavior = true;

streamDeck.actions.registerAction(new OutlookFocusAction());
streamDeck.actions.registerAction(new OutlookNewMailAction());
streamDeck.actions.registerAction(new OutlookSwitchViewAction());
streamDeck.actions.registerAction(new OutlookNewMeetingAction());
streamDeck.actions.registerAction(new OutlookNextMeetingAction());

streamDeck.connect();
