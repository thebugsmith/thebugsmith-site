---
title: Firmware, under the hood.
category: Experimental research
card_type: EXPERIMENTAL RESEARCH
filter: systems
file: firmware-lab.md
card: Exploring controller firmware, custom LED behavior, and a Python update tool.
summary: "Exploring 8BitDo controller firmware: custom LED behavior, button combinations, and a Python command-line tool for firmware workflows."
art: firmware
caption: BELOW THE ABSTRACTION
art_note: the hardware is only the beginning.
tags: [Binary reverse engineering, Python, Firmware, CLI tooling]
card_tags: [Reverse engineering, Python, Firmware]
note: Experimental work. Hardware support and firmware patches require model-specific validation; this portfolio does not imply that every model or patch is tested.
order: 2
---

## Follow the behavior back to the bytes.

My interest here is understanding how a controller behaves beneath its user interface, and turning that understanding into small, useful changes. Related work includes investigating firmware updates and cross-platform command-line support.
