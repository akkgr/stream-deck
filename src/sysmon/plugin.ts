import streamDeck from "@elgato/streamdeck";
import { CpuAction } from "./actions/cpu";
import { DiskAction } from "./actions/disk";
import { GpuAction } from "./actions/gpu";
import { MemoryAction } from "./actions/memory";
import { OverviewAction } from "./actions/overview";
import { TemperatureAction } from "./actions/temperature";

streamDeck.logger.setLevel("info");
streamDeck.settings.useLegacySettingsBehavior = true;

streamDeck.actions.registerAction(new CpuAction());
streamDeck.actions.registerAction(new GpuAction());
streamDeck.actions.registerAction(new MemoryAction());
streamDeck.actions.registerAction(new DiskAction());
streamDeck.actions.registerAction(new TemperatureAction());
streamDeck.actions.registerAction(new OverviewAction());

streamDeck.connect();
