-- Mevcut filo kartları modele uymayan stok fotoğraf ve sapmış teknik değer taşıyordu.
-- Yalnız DrivePulse filo kimlikleri güncellenir; sahip ilanları dokunulmaz.

update public.cars as car
set
  engine_type = fleet.engine_type,
  image_urls = fleet.image_urls,
  power_hp = fleet.power_hp,
  fuel_consumption_l_per_100km = fleet.fuel_consumption_l_per_100km,
  electric_range_km = fleet.electric_range_km,
  seats = fleet.seats,
  trunk_liters = fleet.trunk_liters
from (
  values
    (
      '10000000-0000-4000-8000-000000000001'::uuid,
      '1.4 Fire',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Fiat_Tipo_Sedan_Facelift_Leonberg_2022_1X7A0412.jpg/1280px-Fiat_Tipo_Sedan_Facelift_Leonberg_2022_1X7A0412.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/2019_Fiat_Tipo_berlina_4-porte.jpg/1280px-2019_Fiat_Tipo_berlina_4-porte.jpg'
      ],
      95,
      6.5::numeric,
      null::integer,
      5,
      520
    ),
    (
      '10000000-0000-4000-8000-000000000002'::uuid,
      '1.0 TCe',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Renault_Clio_V_%282023%29_1X7A1577.jpg/1280px-Renault_Clio_V_%282023%29_1X7A1577.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Renault_Clio_TCe_100_Intens_2023_%2852791916778%29.jpg/1280px-Renault_Clio_TCe_100_Intens_2023_%2852791916778%29.jpg'
      ],
      90,
      5.0::numeric,
      null::integer,
      5,
      391
    ),
    (
      '10000000-0000-4000-8000-000000000003'::uuid,
      '1.8 Hybrid',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/2024_Toyota_Corolla_LE_in_Classic_Silver_Metallic%2C_front_right.jpg/1280px-2024_Toyota_Corolla_LE_in_Classic_Silver_Metallic%2C_front_right.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/24_Toyota_Corolla_Hybrid_SE.jpg/1280px-24_Toyota_Corolla_Hybrid_SE.jpg'
      ],
      140,
      4.5::numeric,
      null::integer,
      5,
      471
    ),
    (
      '10000000-0000-4000-8000-000000000004'::uuid,
      '1.2 TCe 130',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Dacia_Duster_III_IMG_8961.jpg/1280px-Dacia_Duster_III_IMG_8961.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Dacia_Duster_TCe_130_Extreme_%28III%29_%E2%80%93_f_13102024.jpg/1280px-Dacia_Duster_TCe_130_Extreme_%28III%29_%E2%80%93_f_13102024.jpg'
      ],
      130,
      5.5::numeric,
      null::integer,
      5,
      517
    ),
    (
      '10000000-0000-4000-8000-000000000005'::uuid,
      '2.0 TDI',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/2022_Volkswagen_Tiguan_R-Line_TSi_S-A_1.5_Front.jpg/1280px-2022_Volkswagen_Tiguan_R-Line_TSi_S-A_1.5_Front.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/VW_Tiguan_II_Facelift_front.jpg/1280px-VW_Tiguan_II_Facelift_front.jpg'
      ],
      150,
      5.9::numeric,
      null::integer,
      5,
      615
    ),
    (
      '10000000-0000-4000-8000-000000000006'::uuid,
      '77.4 kWh RWD',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/09/2024_Hyundai_IONIQ_5_Preferred_Long_Range_AWD_in_Cyber_Grey%2C_front_left%2C_2024-03-31.jpg/1280px-2024_Hyundai_IONIQ_5_Preferred_Long_Range_AWD_in_Cyber_Grey%2C_front_left%2C_2024-03-31.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/2024_Hyundai_IONIQ_5_Preferred_Long_Range_AWD_in_Cyber_Grey%2C_rear_left%2C_2024-03-31.jpg/1280px-2024_Hyundai_IONIQ_5_Preferred_Long_Range_AWD_in_Cyber_Grey%2C_rear_left%2C_2024-03-31.jpg'
      ],
      229,
      null::numeric,
      507,
      5,
      527
    ),
    (
      '10000000-0000-4000-8000-000000000007'::uuid,
      'Dual Motor AWD',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/2024_Tesla_Model_Y_RWD_front.jpg/1280px-2024_Tesla_Model_Y_RWD_front.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/2024_Tesla_Model_Y_RWD_rear.jpg/1280px-2024_Tesla_Model_Y_RWD_rear.jpg'
      ],
      514,
      null::numeric,
      533,
      5,
      854
    ),
    (
      '10000000-0000-4000-8000-000000000008'::uuid,
      '2.0 TwinPower',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/BMW_G60_520i_1X7A1693.jpg/1280px-BMW_G60_520i_1X7A1693.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/86/BMW_G60_520i_1X7A2443.jpg/1280px-BMW_G60_520i_1X7A2443.jpg'
      ],
      208,
      6.1::numeric,
      null::integer,
      5,
      520
    ),
    (
      '10000000-0000-4000-8000-000000000009'::uuid,
      '2.0 TDI',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Audi_A6_40_TDI_C8_S_Line_Glacier_White_Metallic_%281%29.jpg/1280px-Audi_A6_40_TDI_C8_S_Line_Glacier_White_Metallic_%281%29.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Audi_A6_C8_white_%285%29.jpg/1280px-Audi_A6_C8_white_%285%29.jpg'
      ],
      204,
      4.8::numeric,
      null::integer,
      5,
      530
    ),
    (
      '10000000-0000-4000-8000-00000000000a'::uuid,
      '2.0 M254',
      array[
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Mercedes-Benz_W214_E_200_AVANTGARDE_High_Tech_Silver_%281%29.jpg/1280px-Mercedes-Benz_W214_E_200_AVANTGARDE_High_Tech_Silver_%281%29.jpg',
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Mercedes-Benz_E_200_AVANTGARDE_%284AA-214050C%29_front.jpg/1280px-Mercedes-Benz_E_200_AVANTGARDE_%284AA-214050C%29_front.jpg'
      ],
      204,
      6.8::numeric,
      null::integer,
      5,
      540
    )
) as fleet (
  id,
  engine_type,
  image_urls,
  power_hp,
  fuel_consumption_l_per_100km,
  electric_range_km,
  seats,
  trunk_liters
)
where car.id = fleet.id
  and car.owner_id is null;
