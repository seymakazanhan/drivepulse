-- Katalog kartında aracın tamamı görünsün diye Corolla ve Tiguan kapak fotoğrafları yenilendi.

update public.cars
set image_urls = array[
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/2024_Toyota_Corolla_LE_in_Classic_Silver_Metallic%2C_front_right.jpg/1280px-2024_Toyota_Corolla_LE_in_Classic_Silver_Metallic%2C_front_right.jpg',
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/24_Toyota_Corolla_Hybrid_SE.jpg/1280px-24_Toyota_Corolla_Hybrid_SE.jpg'
]
where id = '10000000-0000-4000-8000-000000000003'
  and owner_id is null;

update public.cars
set image_urls = array[
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/2022_Volkswagen_Tiguan_R-Line_TSi_S-A_1.5_Front.jpg/1280px-2022_Volkswagen_Tiguan_R-Line_TSi_S-A_1.5_Front.jpg',
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/VW_Tiguan_II_Facelift_front.jpg/1280px-VW_Tiguan_II_Facelift_front.jpg'
]
where id = '10000000-0000-4000-8000-000000000005'
  and owner_id is null;
