/* Linker script for WCH CH32V002 (16K flash, 4K RAM) / CH32V003 (16K flash, 2K RAM). */
ENTRY(InterruptVector)

__flash_size = DEFINED(__flash_size) ? __flash_size : 16K;
__ram_size   = DEFINED(__ram_size)   ? __ram_size   : 4K;

MEMORY
{
  FLASH (rx)  : ORIGIN = 0x00000000, LENGTH = __flash_size
  RAM   (xrw) : ORIGIN = 0x20000000, LENGTH = __ram_size
}

SECTIONS
{
  .init :
  {
    _sinit = .;
    . = ALIGN(4);
    KEEP(*(SORT_NONE(.init)))
    . = ALIGN(4);
    _einit = .;
  } >FLASH AT>FLASH

  .text :
  {
    . = ALIGN(4);
    *(.text)
    *(.text.*)
    *(.rodata)
    *(.rodata.*)
    . = ALIGN(4);
    PROVIDE(_etext = .);
  } >FLASH AT>FLASH

  .data : ALIGN(4)
  {
    PROVIDE(_data_vma = .);
    __global_pointer$ = . + 0x3fc;
    *(.data .data.*)
    . = ALIGN(4);
    *(.sdata .sdata.*)
    *(.srodata .srodata.*)
    . = ALIGN(4);
    PROVIDE(_edata = .);
  } >RAM AT>FLASH

  PROVIDE(_data_lma = LOADADDR(.data));

  .bss (NOLOAD) : ALIGN(4)
  {
    PROVIDE(_sbss = .);
    *(.sbss .sbss.*)
    *(.bss .bss.*)
    *(COMMON)
    . = ALIGN(4);
    PROVIDE(_ebss = .);
  } >RAM

  PROVIDE(_end = _ebss);
  PROVIDE(_eusrstack = ORIGIN(RAM) + LENGTH(RAM));

  /DISCARD/ :
  {
    *(.note .note.*)
    *(.eh_frame .eh_frame.*)
    *(.comment .comment.*)
  }
}
