from pptx import Presentation
from pptx.util import Inches
import os

prs = Presentation(r'c:\Users\Sud\Desktop\BrowseCart\BrowseCart_Presentation.pptx')

# The images we have
images = [
    r'C:\Users\Sud\.gemini\antigravity\brain\5703a7ee-805d-499b-ab6d-aa9e06fe7302\media__1778162109534.png',
    r'C:\Users\Sud\.gemini\antigravity\brain\5703a7ee-805d-499b-ab6d-aa9e06fe7302\media__1778162109717.png',
    r'C:\Users\Sud\.gemini\antigravity\brain\5703a7ee-805d-499b-ab6d-aa9e06fe7302\media__1778162109899.png',
    r'C:\Users\Sud\.gemini\antigravity\brain\5703a7ee-805d-499b-ab6d-aa9e06fe7302\media__1778162109916.png',
    r'C:\Users\Sud\.gemini\antigravity\brain\5703a7ee-805d-499b-ab6d-aa9e06fe7302\media__1778162110063.png'
]

# Distribute them on slides (Slide numbers are 0-indexed)
# Slide 2: Project Overview (Index 2)
# Slide 6: Project Objectives (Index 6)
# Slide 8: Key Components (Index 8)
# Slide 10: Dataset Descriptions (Index 10)
# Slide 12: Implementation Outcomes (Index 12)

slide_indices = [2, 6, 8, 10, 12]

for idx, img_path in zip(slide_indices, images):
    if os.path.exists(img_path):
        slide = prs.slides[idx]
        # Adjust position as needed, right side of the slide is usually open
        slide.shapes.add_picture(img_path, Inches(6.5), Inches(1.5), width=Inches(3.0))

prs.save(r'c:\Users\Sud\Desktop\BrowseCart\BrowseCart_Presentation.pptx')
print("Images added to presentation successfully.")
