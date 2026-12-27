"""Fetch the CC0 MakeHuman source data at a fixed revision for offline sculpting."""

from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

revision = "a8bc2d54ff0ac92e78ff71431b1023eda42bf482"
url = f"https://raw.githubusercontent.com/makehumancommunity/makehuman/{revision}/makehuman/data"
files = {
    "3dobjs/base.obj": "8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c",
    "rigs/default.mhskel": "99f179bce0aa850b45d4191a1d0d234c5851f881c057439470ded3bddf729a24",
    "rigs/default_weights.mhw": "0f3641d651ae3d00ad6b4ccee43142edb109d3bd909d27d9e4139ef1beed8625",
    "targets/macrodetails/asian-male-young.target": "ed2e8c191cb6b87b4a2d97c80486acb2604fa549316c7aa2a738a5d5a14334dc",
    "targets/macrodetails/caucasian-male-young.target": "70e228ba7164737dae664454394536fc5935fa48d333c1a97d77e2dc6eacc5f5",
    "targets/macrodetails/universal-male-young-maxmuscle-averageweight.target": "c171ff9cc95e96273beb3e3b1969a01988c2d4982ebc6fe04bf81cf72ee3b295",
}
if __name__ == "__main__":
    directory = Path(__file__).parent / "inputs"
    directory.mkdir(exist_ok=True)
    for name, digest in files.items():
        path = directory / Path(name).name
        if path.exists() and sha256(path.read_bytes()).hexdigest() == digest:
            continue
        with urlopen(f"{url}/{name}", timeout=45) as source:
            data = source.read()
        if sha256(data).hexdigest() != digest:
            raise ValueError(f"Unexpected data for {name}")
        path.write_bytes(data)
