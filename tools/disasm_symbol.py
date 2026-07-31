#!/usr/bin/env python3
"""Disassemble named symbols from the classic Thumpies Mach-O (requires capstone)."""
from __future__ import annotations
import argparse
from pathlib import Path
from macho_symbols import MachO
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM, CS_MODE_THUMB, CS_MODE_LITTLE_ENDIAN
from capstone.arm import ARM_OP_IMM

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('file',type=Path); ap.add_argument('patterns',nargs='+'); ap.add_argument('--arch',type=int,default=1); ns=ap.parse_args()
    m=MachO(ns.file,ns.arch); names={s.value&~1:s.name for s in m.symbols if s.name and (s.kind&0x0e)==0x0e}
    done=set()
    for s in m.symbols:
        if s.value in done or not any(p in s.name for p in ns.patterns) or (s.kind&0x0e)!=0x0e: continue
        done.add(s.value); thumb=bool(s.desc&0x8 or s.value&1)
        size=min(4096,m.symbol_size(s)); addr=s.value&~1
        md=Cs(CS_ARCH_ARM,(CS_MODE_THUMB if thumb else CS_MODE_ARM)|CS_MODE_LITTLE_ENDIAN); md.detail=True
        print(f'\n## {s.name} @{addr:08x} size={size} {"THUMB" if thumb else "ARM"}')
        for ins in md.disasm(m.bytes_at(addr,size),addr):
            target=''
            if ins.mnemonic.startswith('bl') and ins.operands and ins.operands[0].type==ARM_OP_IMM:
                a=ins.operands[0].imm&~1; target=' ; '+names.get(a,f'{a:#x}')
            print(f'{ins.address:08x}: {ins.bytes.hex():10s} {ins.mnemonic:9s} {ins.op_str}{target}')
if __name__=='__main__': main()
