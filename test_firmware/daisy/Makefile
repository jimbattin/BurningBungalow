# bbtest: the BurningBungalow test harness firmware on the Daisy Seed (src/main.cpp; ../README.md). One image,
# build/hothouse/bbtest.bin, which runs from SRAM, loaded from QSPI (0x90040000) by the Daisy bootloader.
# From libDaisy's core Makefile: `make program-dfu` flashes $(BUILD_DIR)/$(TARGET).bin through the bootloader's DFU
# (tap RESET, press BOOT during the bootloader's LED pulse first); `make program-midi` does it unattended: it sends the
# DFU frames over USB-MIDI, then runs dfu-util (../tools/bbtest.ts flash).

export APP_TYPE = BOOT_SRAM

# BOARD: hothouse (the BurningBungalow main board, a HotHouse fork; src/board.h).
BOARD ?= hothouse
ifneq ($(BOARD),hothouse)
$(error BOARD must be hothouse, not '$(BOARD)')
endif

# Source lists must be set before including the core Makefile: it evaluates vpath directives at parse time.
TARGET = bbtest
CPP_SOURCES = src/main.cpp src/usb_link.cpp src/panel.cpp
override BUILD_DIR = build/hothouse
$(shell mkdir -p $(BUILD_DIR))

# libDaisy is the test_firmware/daisy/libDaisy submodule (v9.0.0).
LIBDAISY_DIR ?= libDaisy
# Stop with the fix if the libDaisy submodule, its nested driver submodules, or its library is missing.
ifeq ($(wildcard $(LIBDAISY_DIR)/core/Makefile),)
$(error libDaisy not found at test_firmware/daisy/libDaisy. From the repo root run: git submodule update --init --recursive && make -C test_firmware/daisy/libDaisy)
endif
ifeq ($(wildcard $(LIBDAISY_DIR)/Drivers/STM32H7xx_HAL_Driver/Inc/stm32h7xx_hal.h),)
$(error libDaisy's driver submodules are missing under test_firmware/daisy/libDaisy. From the repo root run: git submodule update --init --recursive && make -C test_firmware/daisy/libDaisy)
endif
ifeq ($(wildcard $(LIBDAISY_DIR)/build/libdaisy.a),)
$(error libdaisy.a not built. From the repo root run: make -C test_firmware/daisy/libDaisy)
endif
include cmsis_fft.mk

OPT = -O2
CPP_STANDARD = -std=gnu++17

# The build id the Identity Reply carries (src/link.h): the repo's short commit, with +dirty when tracked
# files differ, or unknown outside git. $(BUILD_DIR)/build_id.c is rewritten only when the id changes, so an
# unchanged tree relinks nothing.
BUILD_ID_HEAD := $(shell git -C $(CURDIR)/.. rev-parse --short HEAD 2>/dev/null)
BUILD_ID := $(if $(BUILD_ID_HEAD),$(BUILD_ID_HEAD)$(if $(shell git -C $(CURDIR)/.. status --porcelain --untracked-files=no 2>/dev/null),+dirty),unknown)
BUILD_ID_C := $(BUILD_DIR)/build_id.c
BUILD_ID_SRC := const char kBuildId[] = "$(BUILD_ID)";
ifneq ($(BUILD_ID_SRC),$(shell cat $(BUILD_ID_C) 2>/dev/null))
$(shell printf '%s\n' '$(BUILD_ID_SRC)' > $(BUILD_ID_C))
endif
C_SOURCES = $(BUILD_ID_C) $(addprefix $(LIBDAISY_DIR)/Drivers/CMSIS-DSP/Source/,$(CMSIS_FFT_FILES))

SYSTEM_FILES_DIR = $(LIBDAISY_DIR)/core
include $(SYSTEM_FILES_DIR)/Makefile
.PHONY: all clean program program-dfu program-boot program-midi openocd debug debug_client

C_DEFS += $(CMSIS_FFT_DEFS)
C_INCLUDES += -I$(LIBDAISY_DIR)/Drivers/CMSIS-DSP/PrivateInclude
CMSIS_OBJS := $(addprefix $(BUILD_DIR)/,$(notdir $(CMSIS_FFT_FILES:.c=.o)))
# Recompile CMSIS when its table selection changes: the core rule's prerequisites do not include cmsis_fft.mk.
$(CMSIS_OBJS): cmsis_fft.mk

# src/usb_link.cpp flushes EP0's stale IN packet on each SETUP: libDaisy's calls to USBD_LL_SetupStage go through it.
LDFLAGS += -Wl,--wrap=USBD_LL_SetupStage

# Unattended flash: DFU frames over USB-MIDI (this image's, then every known pedal's), dfu-util, then the Identity
# with this build id.
program-midi: $(BUILD_DIR)/$(TARGET).bin
	cd .. && bun tools/bbtest.ts flash daisy/$(BUILD_DIR)/$(TARGET).bin --build $(BUILD_ID)
