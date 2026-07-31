#!/usr/bin/env python3
"""Small dependency-free symbol/section reader for the classic Thumpies fat Mach-O."""
from __future__ import annotations
import argparse, struct
from dataclasses import dataclass
from pathlib import Path

@dataclass
class Section:
    sect: str; seg: str; addr: int; size: int; offset: int

@dataclass
class Symbol:
    name: str; value: int; kind: int; section: int; desc: int

class MachO:
    def __init__(self, path: Path, arch_index: int = 1):
        self.raw = path.read_bytes()
        magic, count = struct.unpack_from('>II', self.raw)
        if magic != 0xCAFEBABE: raise ValueError('expected fat 32-bit Mach-O')
        arches = [struct.unpack_from('>IIIII', self.raw, 8+i*20) for i in range(count)]
        self.cputype,self.cpusubtype,self.base,self.length,_ = arches[arch_index]
        b=self.raw; o=self.base
        if struct.unpack_from('<I',b,o)[0] != 0xFEEDFACE: raise ValueError('expected little-endian MH_MAGIC')
        _,_,_,_,ncmds,sizeofcmds,_=struct.unpack_from('<IIIIIII',b,o)
        p=o+28; self.sections=[]; symtab=None
        for _ in range(ncmds):
            cmd,cmdsize=struct.unpack_from('<II',b,p)
            if cmd==1:
                segname=b[p+8:p+24].split(b'\0')[0].decode('ascii','replace')
                vmaddr,vmsize,fileoff,filesize,_,_,nsects,_=struct.unpack_from('<IIIIIIII',b,p+24)
                q=p+56
                for __ in range(nsects):
                    sect=b[q:q+16].split(b'\0')[0].decode('ascii','replace')
                    seg=b[q+16:q+32].split(b'\0')[0].decode('ascii','replace')
                    addr,size,offset=struct.unpack_from('<III',b,q+32)
                    self.sections.append(Section(sect,seg,addr,size,offset))
                    q+=68
            elif cmd==2: symtab=struct.unpack_from('<IIII',b,p+8)
            p+=cmdsize
        if not symtab: raise ValueError('LC_SYMTAB missing')
        symoff,nsyms,stroff,strsize=symtab
        strings=b[o+stroff:o+stroff+strsize]
        self.symbols=[]
        for i in range(nsyms):
            strx,typ,sect,desc,value=struct.unpack_from('<IBBHI',b,o+symoff+i*12)
            if strx>=len(strings): continue
            end=strings.find(b'\0',strx)
            name=strings[strx:end].decode('utf8','replace')
            self.symbols.append(Symbol(name,value,typ,sect,desc))
        self.symbols.sort(key=lambda s:(s.value,s.name))
    def file_offset(self, addr:int):
        addr &= ~1
        for s in self.sections:
            if s.addr<=addr<s.addr+s.size: return self.base+s.offset+(addr-s.addr)
        return None
    def bytes_at(self, addr:int, size:int):
        p=self.file_offset(addr)
        return self.raw[p:p+size] if p is not None else b''
    def symbol_size(self,sym:Symbol):
        a=sym.value&~1
        following=[x.value&~1 for x in self.symbols if (x.value&~1)>a and self.file_offset(x.value) is not None]
        return (min(following)-a) if following else 256

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('file',type=Path); ap.add_argument('patterns',nargs='*'); ap.add_argument('--arch',type=int,default=1); ns=ap.parse_args()
    m=MachO(ns.file,ns.arch)
    print(f'arch={ns.arch} cpu={m.cputype}/{m.cpusubtype} offset={m.base} length={m.length} sections={len(m.sections)} symbols={len(m.symbols)}')
    for s in m.symbols:
        if not ns.patterns or any(p in s.name for p in ns.patterns): print(f'{s.value:08x} size~{m.symbol_size(s):5d} type={s.kind:02x} sect={s.section:02x} desc={s.desc:04x} {s.name}')
if __name__=='__main__': main()
