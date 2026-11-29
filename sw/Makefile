all : flash

TARGET:=main

TARGET_MCU?=CH32V002
include ../../../cnlohr/ch32fun/ch32fun/ch32fun.mk

flash : $(TARGET).bin
	../bin/wch.js flash $(TARGET).bin

nrst-gpio :
	../bin/wch.js nrst-gpio

clean : cv_clean
