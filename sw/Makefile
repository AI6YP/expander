TARGET     := main
TARGET_MCU ?= CH32V002

# Auto-detect bare-metal RISC-V GCC prefix
ifneq ($(shell which riscv64-unknown-elf-gcc 2>/dev/null),)
  PREFIX ?= riscv64-unknown-elf
else ifneq ($(shell which riscv64-none-elf-gcc 2>/dev/null),)
  PREFIX ?= riscv64-none-elf
else ifneq ($(shell which riscv32-unknown-elf-gcc 2>/dev/null),)
  PREFIX ?= riscv32-unknown-elf
else ifneq ($(shell which riscv-none-elf-gcc 2>/dev/null),)
  PREFIX ?= riscv-none-elf
else
  PREFIX ?= riscv64-unknown-elf
endif

CC      := $(PREFIX)-gcc
OBJCOPY := $(PREFIX)-objcopy
OBJDUMP := $(PREFIX)-objdump

GCCMAJOR    := $(firstword $(subst ., ,$(shell $(CC) -dumpversion)))
GCC_HAS_ZMM := $(if $(filter 1 2 3 4 5 6 7 8 9 10 11 12,$(GCCMAJOR)),0,1)

ifeq ($(TARGET_MCU),CH32V003)
  CFLAGS_ARCH := -march=rv32ec -mabi=ilp32e -DCH32V003=1
  RAM_SIZE    := 2K
else ifeq ($(TARGET_MCU),CH32V002)
  ifeq ($(GCC_HAS_ZMM),1)
    CFLAGS_ARCH := -march=rv32ec_zmmul -mabi=ilp32e
  else
    CFLAGS_ARCH := -march=rv32ec -mabi=ilp32e
  endif
  CFLAGS_ARCH += -DCH32V002=1 -DCH32V00x=1
  RAM_SIZE    := 4K
else
  $(error Unsupported TARGET_MCU '$(TARGET_MCU)' (expected CH32V002 or CH32V003))
endif

ifdef TEST_MODE
  CFLAGS_MODE := -DTEST_MODE=$(TEST_MODE)
endif

SRCS          := startup.c $(TARGET).c
LINKER_SCRIPT := ch32v00x.ld

CFLAGS  ?= -g -Os -flto -ffreestanding -nostdlib \
           -ffunction-sections -fdata-sections -msmall-data-limit=8 \
           -fno-tree-loop-distribute-patterns -Wall -Wextra
CFLAGS  += $(CFLAGS_ARCH) $(CFLAGS_MODE) -I. $(EXTRA_CFLAGS)

LDFLAGS := -T $(LINKER_SCRIPT) -Wl,--defsym=__ram_size=$(RAM_SIZE) \
           -Wl,--gc-sections -Wl,--print-memory-usage -Wl,-Map=$(TARGET).map

.PHONY: all build flash nrst-gpio unbrick clean

all: flash

build: $(TARGET).bin

$(TARGET).elf: $(SRCS) ch32v00x.h $(LINKER_SCRIPT)
	$(CC) $(CFLAGS) $(SRCS) $(LDFLAGS) -o $@

$(TARGET).bin: $(TARGET).elf
	$(OBJDUMP) -S $< > $(TARGET).lst
	$(OBJCOPY) -O binary $< $(TARGET).bin
	$(OBJCOPY) -O ihex $< $(TARGET).hex

flash: $(TARGET).bin
	../bin/wch.js flash $(TARGET).bin

nrst-gpio:
	../bin/wch.js nrst-gpio

unbrick:
	../bin/wch.js unbrick

clean:
	rm -f $(TARGET).elf $(TARGET).bin $(TARGET)_ext.bin $(TARGET).hex $(TARGET).lst $(TARGET).map
