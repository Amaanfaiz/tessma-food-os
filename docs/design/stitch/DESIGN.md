---
version: alpha
name: Tessma Food OS
description: Online ordering and kitchen screens for several food brands cooked in one kitchen.
colors:
  primary: "#0A665A"
  primary-hover: "#08544A"
  primary-soft: "#E7F5F2"
  on-primary: "#FFFFFF"
  surface: "#FFFFFF"
  canvas: "#FAF6F0"
  border: "#E6DDD0"
  border-strong: "#7A6E61"
  ink: "#1F1916"
  ink-muted: "#5E554D"
  focus: "#1D4ED8"
  danger: "#A31D1D"
  danger-soft: "#FDF0F0"
  success: "#1D6B34"
  success-soft: "#EDF9F0"
  warning: "#7A4A00"
  warning-soft: "#FFF7E6"
  info: "#1E4FBF"
  info-soft: "#EEF4FF"
  brand-burger: "#B3261E"
  on-brand-burger: "#FFFFFF"
  brand-chicken: "#F2B705"
  on-brand-chicken: "#000000"
  brand-stew: "#3D5A80"
  on-brand-stew: "#FFFFFF"
typography:
  headline-lg:
    fontFamily: Fraunces
    fontSize: 30px
    fontWeight: 700
    lineHeight: 1.2
  headline-md:
    fontFamily: Fraunces
    fontSize: 24px
    fontWeight: 700
    lineHeight: 1.3
  headline-sm:
    fontFamily: Fraunces
    fontSize: 20px
    fontWeight: 700
    lineHeight: 1.4
  title:
    fontFamily: Fraunces
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.5
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.5
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.5
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: 8px
  md: 14px
  lg: 20px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    height: 44px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  button-brand:
    backgroundColor: "{colors.brand-burger}"
    textColor: "{colors.on-brand-burger}"
    typography: "{typography.label-md}"
    rounded: "{rounded.full}"
    height: 44px
  button-kitchen:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.md}"
    height: 48px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: 16px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    height: 44px
  badge-sold-out:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
  badge-new:
    backgroundColor: "{colors.info-soft}"
    textColor: "{colors.info}"
    rounded: "{rounded.full}"
  badge-preparing:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    rounded: "{rounded.full}"
  badge-ready:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    rounded: "{rounded.full}"
---

# Tessma Food OS

## Overview

One kitchen cooks for several food brands. Customers order from any of them in one basket and
collect it together. Staff cook from a tablet on the wall.

The two sides feel different on purpose:

- **Customer screens sell.** Appetising, warm, confident and premium. Food comes first, prices are
  clear, checkout is short. Designed for a phone held in one hand.
- **Staff screens are fast.** Calm, plain and high contrast. Few taps, big targets, readable from
  two metres away. No decoration.

Every brand has its own personality, but they share one layout and one set of components.

The tokens here are **Look A, "Warm & Appetising"**, chosen for the customer screens. Staff screens keep a
plain look: white and light grey (#F6F7F9) backgrounds, one sans-serif font, and tighter corners.

## Colors

- **Primary teal** is the platform's own colour: staff screens, links, and actions that belong to
  the whole order, such as "View basket" and "Place order".
- **Brand colours** belong to one food brand each: its banner, its tab and its "Add" buttons. The
  three here are examples; each business sets its own, so the layout must work with **any** colour,
  light or dark. Text on a brand colour is white or black, whichever is easier to read.
- **Status colours** (danger, success, warning, info) only ever mean a status. They always come
  with a word, never colour alone.
- **Border** is for decoration only. Form controls use **border-strong**.

## Typography

Customer headings and dish names use Fraunces, a warm serif. Everything else uses Plus Jakarta Sans. Staff
screens and collection codes never use the serif. Body text is 16 px and never smaller for
reading. 14 px is only for secondary details. Prices use figures of equal width so they line up.

## Layout

A 4 px scale. Customer screens start at 390 px wide with 16 px margins, one column, and grow to two
columns on a desktop, at most 1024 px wide. The kitchen board is designed for a 1280 × 800 landscape
tablet. The main action on a phone sits within thumb reach at the bottom.

## Elevation & Depth

Mostly flat: white cards on a cream canvas with a thin border and a very soft shadow. A stronger
shadow is only for things that float above the page: dialogs and the undo bar.

## Shapes

Soft and friendly: main buttons, badges and brand tabs are fully round, inputs and choices are 14 px, cards
and dialogs 20 px.

## Motion & Micro-interaction

Short and quiet. Nothing loops, and nothing on the kitchen board moves under a finger. Everything
still works with "reduce motion" on.

## Voice & Content Strategy

- Plain, friendly British English. Short sentences, sentence case, no exclamation marks.
- Buttons say what happens: "Place order", "Go to checkout", never "Submit" or "OK".
- Say **basket** (not cart), **collect** (not pick up), **kitchen** (not store or branch),
  **sold out** (not unavailable).
- Errors say what happened and what to do next.
- Money looks like £8.50. Times look like 18:30.

## Components

- **Buttons:** at least 44 px tall, 48 px in the kitchen. One main action per screen.
- **Dish card:** name, short description, allergens, price, "Add". It needs two versions: with a photo
  and without one, because not every dish will have a photo.
- **Allergens:** always visible on the dish card, in words. Never hidden behind an icon or a tap.
- **Choices:** a full-width row for each option, at least 44 px tall, with its extra cost on the right.
- **Form fields:** the label sits above the field and stays there. Errors sit between the label and
  the field, in words.
- **Every screen** also needs its loading, empty and error look.

## Do's and Don'ts

- Do keep text contrast at 4.5:1 or better, and control outlines at 3:1 or better.
- Do show a clear 3 px focus outline on everything that can be pressed.
- Do keep sold-out dishes in the list, clearly marked and without an "Add" button.
- Don't put text directly on a photo.
- Don't use colour alone to show a status, a choice or an error.
- Don't use real company names, logos, people or addresses.
- Don't add features that aren't in the prompt, such as delivery, card forms, ratings or a chat.
