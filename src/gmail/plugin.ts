import streamDeck from "@elgato/streamdeck";
import { GmailCalendarAction } from "./actions/calendar";
import { GmailComposeAction } from "./actions/compose";
import { GmailInboxAction } from "./actions/inbox";
import { GmailJumpAction } from "./actions/jump";

streamDeck.logger.setLevel("info");
streamDeck.settings.useLegacySettingsBehavior = true;

streamDeck.actions.registerAction(new GmailInboxAction());
streamDeck.actions.registerAction(new GmailComposeAction());
streamDeck.actions.registerAction(new GmailJumpAction());
streamDeck.actions.registerAction(new GmailCalendarAction());

streamDeck.connect();
