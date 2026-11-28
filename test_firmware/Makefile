# The BurningBungalow test harness (README.md). From this directory:
#   make firmware   build daisy/build/hothouse/bbtest.bin (needs the Arm toolchain on PATH and libDaisy built)
#   make flash      build, then flash the attached Seed over USB-MIDI and dfu-util, unattended (tools/bbtest.ts)
#   make test       the host GoogleTest tests (build/host/tests), then the web app's bun tests
#   make check      tsc and biome over web/ and tools/
#   make web        web/dist/bbtest.html, the single-file web UI
#   make serve      the web UI at http://localhost:3000/
#   make clean      remove the host, firmware and web builds
include daisy/cmsis_fft.mk

HOST_DIR := build/host
# CMSIS-DSP's own host-build switch (__GNUC_PYTHON__): plain C, no Arm intrinsics.
CMSIS_DIR := daisy/libDaisy/Drivers/CMSIS-DSP
HOST_CXXFLAGS := -std=gnu++17 -O2 -g -Wall -Wextra -Werror -Idaisy/src -D__GNUC_PYTHON__ -I$(CMSIS_DIR)/Include
GTEST_CFLAGS := $(shell pkg-config --cflags gtest_main)
GTEST_LIBS := $(shell pkg-config --libs gtest_main)
TEST_SOURCES := $(wildcard tests/*.cpp)
HOST_HEADERS := $(wildcard daisy/src/*.h tests/*.h)
HOST_CMSIS_OBJS := $(addprefix $(HOST_DIR)/cmsis/,$(notdir $(CMSIS_FFT_FILES:.c=.o)))
vpath %.c $(CMSIS_DIR)/Source/TransformFunctions $(CMSIS_DIR)/Source/CommonTables

host: $(HOST_DIR)/tests

$(HOST_DIR)/tests: $(TEST_SOURCES) $(HOST_HEADERS) $(HOST_CMSIS_OBJS) | $(HOST_DIR)
	$(CXX) $(HOST_CXXFLAGS) $(GTEST_CFLAGS) $(TEST_SOURCES) $(HOST_CMSIS_OBJS) -o $@ $(GTEST_LIBS)

# Third-party C: no -Werror, and $(CC) (g++ would compile .c as C++).
$(HOST_DIR)/cmsis/%.o: %.c daisy/cmsis_fft.mk | $(HOST_DIR)/cmsis
	$(CC) -std=gnu11 -O2 -D__GNUC_PYTHON__ $(CMSIS_FFT_DEFS) -I$(CMSIS_DIR)/Include -I$(CMSIS_DIR)/PrivateInclude -c $< -o $@

$(HOST_DIR) $(HOST_DIR)/cmsis:
	mkdir -p $@

test: host
	$(HOST_DIR)/tests
	$(MAKE) -C web test

check:
	$(MAKE) -C web check

firmware:
	$(MAKE) -C daisy -j

flash: firmware
	$(MAKE) -C daisy program-midi

web:
	$(MAKE) -C web html

serve:
	$(MAKE) -C web serve

clean:
	rm -rf build daisy/build
	$(MAKE) -C web clean

.PHONY: host test check firmware flash web serve clean
