from PIL import Image

coin = Image.open("favicon.png").convert("RGBA")
coin = coin.crop(coin.getchannel("A").getbbox())

def make(name, size, scale, background=(0, 0, 0, 0)):
    ratio = size * scale / max(coin.size)
    art = coin.resize((round(coin.width * ratio), round(coin.height * ratio)), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), background)
    canvas.alpha_composite(art, ((size - art.width) // 2, (size - art.height) // 2))
    canvas.save("icons/" + name)

dark = (11, 14, 19, 255)
make("coin-192.png", 192, 0.96)
make("coin-512.png", 512, 0.96)
make("coin-maskable-512.png", 512, 0.68, dark)
make("coin-180.png", 180, 0.80, dark)
print("Icons created successfully")