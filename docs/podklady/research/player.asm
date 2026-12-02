; Reference listing for docs/tap.mjs.
; This is a human-readable reference listing for docs/tap.mjs, not an
; assembler input: the angle-bracket INCBIN blocks and repetition note below
; stand for caller bytes / repeated emitted opcodes. Bytes 8000h..AAABh are
; placed in the TAP CODE data block.

        ORG 8000h
entry:  DI
        LD      SP,0FF00h
        XOR     A
        OUT     (0FEh),A           ; black border
        LD      HL,09000h
        LD      DE,04000h
        LD      BC,01800h
        LDIR                        ; bitmap to display RAM
        LD      HL,08800h
        LD      DE,05800h
        LD      BC,00300h
        LDIR                        ; initial attribute plane A
        LD      A,0A8h
        LD      I,A
        IM      2
        EI

loop:   HALT                        ; wait for one ULA interrupt
        LD      HL,08800h
        LD      DE,05800h
        LD      BC,00300h
        CALL    copier
        HALT                        ; next interrupt selects plane B
        LD      HL,08B00h
        LD      DE,05800h
        LD      BC,00300h
        CALL    copier
        JP      loop

        ORG 8100h
copier: ; 768 consecutive two-byte opcodes ED A0, covering 8100h..86FFh
        ; The generator emits the bytes ED A0 repeated exactly 768 times.
        ORG 8700h
copier_ret:
        RET

        ORG 8800h
attrsA: ; 768 caller-supplied bytes
        INCBIN  "<attrsA:768 bytes>"
attrsB: ; 768 caller-supplied bytes
        INCBIN  "<attrsB:768 bytes>"
        ORG 9000h
bitmap: ; 6144 caller-supplied bytes
        INCBIN  "<bitmap:6144 bytes>"

        ORG 0A800h
im2table:
        DEFS    257,0AAh           ; covers A800h..A900h inclusive

        ORG 0AAAAh
irq:    EI
        RET

; Code/data ranges are all in uncontended upper RAM. The bitmap at 9000h
; and attribute sources are shared as specified; the 48K screen bitmap is
; initialized once and never changed by the player. There is no BASIC return.
